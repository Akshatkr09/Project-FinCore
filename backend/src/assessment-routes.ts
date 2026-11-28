import { Router } from "express";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { Prisma, EntryDirection } from "@prisma/client";
import { z } from "zod";
import { prisma } from "./db.js";
import { requireAuth, requireRoles } from "./auth.js";
import { HttpError } from "./http.js";
import { env } from "./config.js";

export const assessmentRoutes = Router();
const customerOnly = requireAuth;
const ops = ["SUPPORT_AGENT", "OPERATIONS_ANALYST", "FINANCE_ADMIN", "PLATFORM_ADMIN"];
const finance = ["FINANCE_ADMIN", "PLATFORM_ADMIN", "OPERATIONS_ANALYST"];
const money = (v: string) => new Prisma.Decimal(v).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
const safePage = (v: unknown, fallback: number, max: number) => Math.min(max, Math.max(1, Number(v) || fallback));

// Beneficiaries: only wallets owned by another customer can be saved.
assessmentRoutes.get("/beneficiaries", customerOnly, async (req, res) => {
  const data = await prisma.beneficiary.findMany({ where: { ownerId: req.principal!.id }, orderBy: { createdAt: "desc" } });
  res.json({ data });
});
assessmentRoutes.post("/beneficiaries", customerOnly, async (req, res) => {
  const x = z.object({ name: z.string().trim().min(2).max(80), walletId: z.string().min(5) }).parse(req.body);
  const wallet = await prisma.wallet.findUnique({ where: { id: x.walletId } });
  if (!wallet || wallet.status !== "ACTIVE") throw new HttpError(404, "Active beneficiary wallet not found", "BENEFICIARY_WALLET_NOT_FOUND");
  if (wallet.userId === req.principal!.id) throw new HttpError(400, "You cannot add your own wallet as a beneficiary", "OWN_WALLET");
  const exists = await prisma.beneficiary.findFirst({ where: { ownerId: req.principal!.id, walletId: x.walletId } });
  if (exists) throw new HttpError(409, "Beneficiary already exists", "BENEFICIARY_EXISTS");
  const data = await prisma.beneficiary.create({ data: { ...x, ownerId: req.principal!.id } });
  res.status(201).json({ beneficiary: data });
});
assessmentRoutes.delete("/beneficiaries/:id", customerOnly, async (req, res) => {
  const item = await prisma.beneficiary.findFirst({ where: { id: String(req.params.id), ownerId: req.principal!.id } });
  if (!item) throw new HttpError(404, "Beneficiary not found", "NOT_FOUND");
  await prisma.beneficiary.delete({ where: { id: item.id } });
  res.status(204).end();
});

// Transaction history with useful filters and total-count pagination.

assessmentRoutes.get("/activity", customerOnly, async (req, res) => {
  const page = safePage(req.query.page, 1, 100000);
  const pageSize = safePage(req.query.pageSize, 20, 100);
  const walletIds = (await prisma.wallet.findMany({ where: { userId: req.principal!.id }, select: { id: true } })).map(w => w.id);
  const where: Prisma.TransferWhereInput = {
    AND: [
      { OR: [{ fromWalletId: { in: walletIds } }, { toWalletId: { in: walletIds } }] },
      ...(typeof req.query.status === "string" ? [{ status: req.query.status as any }] : []),
      ...(typeof req.query.currency === "string" ? [{ currency: String(req.query.currency).toUpperCase() }] : []),
      ...(typeof req.query.from === "string" || typeof req.query.to === "string" ? [{ createdAt: { ...(typeof req.query.from === "string" ? { gte: new Date(String(req.query.from)) } : {}), ...(typeof req.query.to === "string" ? { lte: new Date(String(req.query.to)) } : {}) } }] : [])
    ]
  };
  const [data, total] = await prisma.$transaction([
    prisma.transfer.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.transfer.count({ where })
  ]);
  res.json({ data, page, pageSize, total, pages: Math.ceil(total / pageSize) });
});

// Statements are derived from ledger entries; no mutable balance snapshot is trusted.
assessmentRoutes.get("/statements", customerOnly, async (req, res) => {
  const walletId = String(req.query.walletId || "");
  const from = req.query.from ? new Date(String(req.query.from)) : new Date(Date.now() - 30 * 86400000);
  const to = req.query.to ? new Date(String(req.query.to)) : new Date();
  if (!walletId || Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) throw new HttpError(400, "Valid walletId, from and to values are required", "INVALID_STATEMENT_RANGE");
  const wallet = await prisma.wallet.findFirst({ where: { id: walletId, userId: req.principal!.id }, include: { ledgerAccount: true } });
  if (!wallet?.ledgerAccount) throw new HttpError(404, "Wallet not found", "WALLET_NOT_FOUND");
  const allBefore = await prisma.ledgerEntry.findMany({ where: { accountId: wallet.ledgerAccount.id, createdAt: { lt: from } }, select: { amount: true, direction: true } });
  const entries = await prisma.ledgerEntry.findMany({ where: { accountId: wallet.ledgerAccount.id, createdAt: { gte: from, lte: to } }, include: { transaction: { select: { reference: true, type: true, description: true } } }, orderBy: { createdAt: "asc" } });
  const balanceOf = (rows: { amount: Prisma.Decimal; direction: EntryDirection }[]) => rows.reduce((s, e) => s.add(e.direction === "CREDIT" ? e.amount : e.amount.neg()), new Prisma.Decimal(0));
  const opening = balanceOf(allBefore);
  let running = opening;
  const rows = entries.map(e => { running = running.add(e.direction === "CREDIT" ? e.amount : e.amount.neg()); return { date: e.createdAt, reference: e.transaction.reference, type: e.transaction.type, description: e.transaction.description, direction: e.direction, amount: e.amount.toFixed(2), balance: running.toFixed(2), currency: e.currency }; });
  const credits = entries.filter(e => e.direction === "CREDIT").reduce((s,e)=>s.add(e.amount),new Prisma.Decimal(0));
  const debits = entries.filter(e => e.direction === "DEBIT").reduce((s,e)=>s.add(e.amount),new Prisma.Decimal(0));
  res.json({ walletId, currency: wallet.currency, period: { from, to }, openingBalance: opening.toFixed(2), totalCredits: credits.toFixed(2), totalDebits: debits.toFixed(2), closingBalance: running.toFixed(2), entries: rows, syntheticFunds: true });
});
assessmentRoutes.get("/statements.csv", customerOnly, async (req, res) => {
  // Reuse the JSON statement calculation via an internal request is avoided; calculate a compact export here.
  const walletId = String(req.query.walletId || "");
  const wallet = await prisma.wallet.findFirst({ where: { id: walletId, userId: req.principal!.id }, include: { ledgerAccount: true } });
  if (!wallet?.ledgerAccount) throw new HttpError(404, "Wallet not found", "WALLET_NOT_FOUND");
  const from = req.query.from ? new Date(String(req.query.from)) : new Date(Date.now() - 30 * 86400000);
  const to = req.query.to ? new Date(String(req.query.to)) : new Date();
  const entries = await prisma.ledgerEntry.findMany({ where: { accountId: wallet.ledgerAccount.id, createdAt: { gte: from, lte: to } }, include: { transaction: true }, orderBy: { createdAt: "asc" } });
  const quote = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines = ["date,reference,type,direction,amount,currency", ...entries.map(e => [e.createdAt.toISOString(), e.transaction.reference, e.transaction.type, e.direction, e.amount.toFixed(2), e.currency].map(v => quote(String(v))).join(","))];
  res.setHeader("content-type", "text/csv; charset=utf-8"); res.setHeader("content-disposition", `attachment; filename="fincore-statement-${walletId}.csv"`); res.send(lines.join("\r\n"));
});

// Disputes: customer may dispute only a transfer involving their own wallet.
assessmentRoutes.get("/disputes", customerOnly, async (req, res) => {
  const isOps = ops.includes(req.principal!.role);
  const data = await prisma.dispute.findMany({ where: isOps ? {} : { userId: req.principal!.id }, orderBy: { createdAt: "desc" }, take: 200 });
  res.json({ data });
});
assessmentRoutes.post("/disputes", customerOnly, async (req, res) => {
  const x = z.object({ transferId: z.string().min(5), reason: z.string().trim().min(10).max(1000) }).parse(req.body);
  const transfer = await prisma.transfer.findUnique({ where: { id: x.transferId } });
  if (!transfer) throw new HttpError(404, "Transfer not found", "TRANSFER_NOT_FOUND");
  const wallet = await prisma.wallet.findFirst({ where: { userId: req.principal!.id, id: { in: [transfer.fromWalletId, transfer.toWalletId] } } });
  if (!wallet) throw new HttpError(403, "You cannot dispute this transfer", "TRANSFER_FORBIDDEN");
  const duplicate = await prisma.dispute.findFirst({ where: { userId: req.principal!.id, transferId: transfer.id, status: { in: ["OPEN", "UNDER_REVIEW"] } } });
  if (duplicate) throw new HttpError(409, "An active dispute already exists", "DISPUTE_EXISTS");
  const dispute = await prisma.dispute.create({ data: { userId: req.principal!.id, transferId: transfer.id, reason: x.reason } });
  await prisma.auditEvent.create({ data: { actorId: req.principal!.id, action: "DISPUTE_CREATED", entityType: "Dispute", entityId: dispute.id } });
  res.status(201).json({ dispute });
});
assessmentRoutes.patch("/disputes/:id/status", customerOnly, requireRoles(...ops), async (req, res) => {
  const x = z.object({ status: z.enum(["UNDER_REVIEW", "RESOLVED", "REJECTED"]) }).parse(req.body);
  const existing = await prisma.dispute.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) throw new HttpError(404, "Dispute not found", "NOT_FOUND");
  if (existing.status === "RESOLVED" || existing.status === "REJECTED") throw new HttpError(409, "Closed disputes cannot be changed", "DISPUTE_CLOSED");
  const dispute = await prisma.dispute.update({ where: { id: existing.id }, data: { status: x.status } });
  await prisma.auditEvent.create({ data: { actorId: req.principal!.id, action: "DISPUTE_STATUS_CHANGED", entityType: "Dispute", entityId: dispute.id, metadata: { from: existing.status, to: x.status } } });
  res.json({ dispute });
});

// Payment intents are internal sandbox records. Confirming one invokes the existing atomic ledger transfer.
assessmentRoutes.post("/payment-intents", customerOnly, async (req, res) => {
  const x = z.object({ fromWalletId: z.string().min(5), toWalletId: z.string().min(5), amount: z.string().regex(/^\d+(\.\d{1,2})?$/), currency: z.string().length(3).transform(s => s.toUpperCase()) }).parse(req.body);
  const key = req.header("idempotency-key");
  if (!key || key.length < 8 || key.length > 128) throw new HttpError(400, "A valid Idempotency-Key header is required", "IDEMPOTENCY_KEY_REQUIRED");
  const from = await prisma.wallet.findFirst({ where: { id: x.fromWalletId, userId: req.principal!.id } });
  const to = await prisma.wallet.findUnique({ where: { id: x.toWalletId } });
  if (!from || !to) throw new HttpError(404, "Wallet not found", "WALLET_NOT_FOUND");
  const intent = await prisma.paymentIntent.upsert({ where: { idempotencyKey: key }, update: {}, create: { ...x, ownerId: req.principal!.id, amount: money(x.amount), idempotencyKey: key } });
  res.status(201).json({ paymentIntent: intent, testMode: true });
});
assessmentRoutes.post("/payment-intents/:id/confirm", customerOnly, async (req, res) => {
  const intent = await prisma.paymentIntent.findFirst({ where: { id: String(req.params.id), ownerId: req.principal!.id } });
  if (!intent) throw new HttpError(404, "Payment intent not found", "NOT_FOUND");
  if (intent.status === "SUCCEEDED") return res.json({ paymentIntent: intent, replayed: true });
  if (intent.status !== "CREATED") throw new HttpError(409, "Payment intent cannot be confirmed", "INVALID_PAYMENT_STATE");
  const { transferFunds } = await import("./ledger.js");
  const result = await transferFunds({ fromWalletId: intent.fromWalletId, toWalletId: intent.toWalletId, amount: intent.amount.toFixed(2), currency: intent.currency, ownerId: req.principal!.id, idempotencyKey: `PI-${intent.id}` });
  const updated = await prisma.paymentIntent.update({ where: { id: intent.id }, data: { status: "SUCCEEDED" } });
  res.json({ paymentIntent: updated, transfer: result });
});

// Full/partial refund with a compensating ledger transaction; original entries remain immutable.
assessmentRoutes.post("/transfers/:id/refunds", customerOnly, async (req, res) => {
  const x = z.object({ amount: z.string().regex(/^\d+(\.\d{1,2})?$/), reason: z.string().trim().min(5).max(300) }).parse(req.body);
  const key = req.header("idempotency-key");
  if (!key || key.length < 8 || key.length > 128) throw new HttpError(400, "A valid Idempotency-Key header is required", "IDEMPOTENCY_KEY_REQUIRED");
  const amount = money(x.amount); if (amount.lte(0)) throw new HttpError(400, "Refund amount must be positive", "INVALID_AMOUNT");
  const transfer = await prisma.transfer.findUnique({ where: { id: String(req.params.id) } });
  if (!transfer) throw new HttpError(404, "Transfer not found", "TRANSFER_NOT_FOUND");
  const source = await prisma.wallet.findFirst({ where: { id: transfer.fromWalletId, userId: req.principal!.id }, include: { ledgerAccount: true } });
  const destination = await prisma.wallet.findUnique({ where: { id: transfer.toWalletId }, include: { ledgerAccount: true } });
  if (!source || !destination || !source.ledgerAccount || !destination.ledgerAccount) throw new HttpError(403, "Only the originating customer can request this refund", "TRANSFER_FORBIDDEN");
  const prior = await prisma.refund.findUnique({ where: { idempotencyKey: key } }); if (prior) return res.json({ refund: prior, replayed: true });
  const result = await prisma.$transaction(async tx => {
    const refunds = await tx.refund.findMany({ where: { transferId: transfer.id } });
    const destinationEntries = await tx.ledgerEntry.findMany({ where: { accountId: destination.ledgerAccount!.id }, select: { amount: true, direction: true } });
    const destinationBalance = destinationEntries.reduce((sum, entry) => sum.add(entry.direction === "CREDIT" ? entry.amount : entry.amount.neg()), new Prisma.Decimal(0));
    if (destinationBalance.lt(amount)) throw new HttpError(409, "Recipient wallet has insufficient available funds for this refund", "REFUND_FUNDS_UNAVAILABLE");
    const already = refunds.reduce((s,r)=>s.add(r.amount),new Prisma.Decimal(0));
    if (already.add(amount).gt(transfer.amount)) throw new HttpError(409, "Refund exceeds remaining refundable amount", "REFUND_LIMIT_EXCEEDED");
    const ledger = await tx.ledgerTransaction.create({ data: { reference: `RF-${Date.now()}-${Math.random().toString(36).slice(2,7).toUpperCase()}`, type: "TRANSFER_REFUND", description: x.reason } });
    await tx.ledgerEntry.createMany({ data: [
      { transactionId: ledger.id, accountId: destination.ledgerAccount!.id, direction: "DEBIT", amount, currency: transfer.currency },
      { transactionId: ledger.id, accountId: source.ledgerAccount!.id, direction: "CREDIT", amount, currency: transfer.currency }
    ] });
    const refund = await tx.refund.create({ data: { transferId: transfer.id, ledgerTransactionId: ledger.id, amount, currency: transfer.currency, reason: x.reason, idempotencyKey: key, createdBy: req.principal!.id } });
    if (already.add(amount).equals(transfer.amount)) await tx.transfer.update({ where: { id: transfer.id }, data: { status: "REVERSED" } });
    await tx.auditEvent.create({ data: { actorId: req.principal!.id, action: "TRANSFER_REFUNDED", entityType: "Transfer", entityId: transfer.id, metadata: { refundAmount: amount.toFixed(2), currency: transfer.currency } } });
    return refund;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  res.status(201).json({ refund: result, replayed: false });
});

assessmentRoutes.get("/ops/risk-alerts", customerOnly, requireRoles(...ops), async (_req, res) => {
  const data = await prisma.riskAlert.findMany({ orderBy: { createdAt: "desc" }, take: 200 }); res.json({ data });
});
assessmentRoutes.patch("/ops/risk-alerts/:id", customerOnly, requireRoles(...ops), async (req, res) => {
  const x = z.object({ status: z.enum(["OPEN", "UNDER_REVIEW", "RESOLVED", "DISMISSED"]) }).parse(req.body);
  const alert = await prisma.riskAlert.update({ where: { id: String(req.params.id) }, data: { status: x.status, resolvedAt: x.status === "RESOLVED" || x.status === "DISMISSED" ? new Date() : null } }); res.json({ alert });
});

// Reconciliation compares supplied sandbox provider rows with internal transfers; it never moves money.
assessmentRoutes.post("/ops/reconciliation", customerOnly, requireRoles(...finance), async (req, res) => {
  const x = z.object({ provider: z.string().min(2).max(40), events: z.array(z.object({ reference: z.string(), amount: z.string().regex(/^\d+(\.\d{1,2})?$/), currency: z.string().length(3), status: z.string() })).max(500) }).parse(req.body);
  const report = [] as { reference: string; result: string; expected?: string; received?: string }[];
  for (const event of x.events) {
    const ledger = await prisma.ledgerTransaction.findUnique({ where: { reference: event.reference }, include: { entries: true } });
    if (!ledger) { report.push({ reference: event.reference, result: "UNMATCHED_PROVIDER_EVENT", received: event.amount }); continue; }
    const transfer = await prisma.transfer.findUnique({ where: { ledgerTransactionId: ledger.id } });
    if (!transfer) { report.push({ reference: event.reference, result: "NON_TRANSFER_LEDGER_EVENT" }); continue; }
    const same = transfer.amount.equals(money(event.amount)) && transfer.currency === event.currency.toUpperCase() && transfer.status === event.status.toUpperCase();
    report.push({ reference: event.reference, result: same ? "MATCHED" : "MISMATCH", expected: `${transfer.amount.toFixed(2)} ${transfer.currency} ${transfer.status}`, received: `${event.amount} ${event.currency} ${event.status}` });
  }
  const matchedCount = report.filter(r => r.result === "MATCHED").length;
  const mismatchCount = report.length - matchedCount;
  const run = await prisma.reconciliationRun.create({ data: { provider: x.provider, status: mismatchCount ? "REVIEW_REQUIRED" : "MATCHED", matchedCount, mismatchCount, report: report as any, createdBy: req.principal!.id } });
  await prisma.auditEvent.create({ data: { actorId: req.principal!.id, action: "RECONCILIATION_RUN", entityType: "ReconciliationRun", entityId: run.id, metadata: { matchedCount, mismatchCount } } });
  res.status(201).json({ run, report, disclaimer: "Sandbox reconciliation only; no external settlement is initiated." });
});
assessmentRoutes.get("/ops/reconciliation", customerOnly, requireRoles(...finance), async (_req, res) => { const data = await prisma.reconciliationRun.findMany({ orderBy: { createdAt: "desc" }, take: 100 }); res.json({ data }); });

// Signed sandbox webhook. Signature is HMAC-SHA256 over JSON.stringify(req.body).
assessmentRoutes.post("/webhooks/sandbox", async (req, res) => {
  const signature = req.header("x-fincore-signature") || "";
  const secret = env.ANALYTICS_SERVICE_TOKEN;
  const expected = createHmac("sha256", secret).update(JSON.stringify(req.body)).digest("hex");
  const a = Buffer.from(signature); const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new HttpError(401, "Invalid webhook signature", "INVALID_SIGNATURE");
  const x = z.object({ eventId: z.string().min(3), eventType: z.string(), reference: z.string().optional(), payload: z.unknown().optional() }).parse(req.body);
  const hash = createHash("sha256").update(JSON.stringify(req.body)).digest("hex");
  try { await prisma.processedWebhook.create({ data: { provider: "SANDBOX", eventId: x.eventId, payloadHash: hash } }); }
  catch (e) { if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return res.json({ accepted: true, duplicate: true }); throw e; }
  res.status(202).json({ accepted: true, duplicate: false, eventType: x.eventType });
});

assessmentRoutes.get("/ops/health", customerOnly, requireRoles(...ops), async (_req, res) => {
  const [users, wallets, transfers, disputes] = await Promise.all([prisma.user.count(), prisma.wallet.count(), prisma.transfer.count(), prisma.dispute.count()]);
  res.json({ status: "ok", counts: { users, wallets, transfers, disputes }, environment: "synthetic" });
});

