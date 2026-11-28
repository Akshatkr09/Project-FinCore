# FinCore

Educational digital wallet, ledger and payment-processing platform. Uses synthetic funds only.

## Stack
Next.js + TypeScript, Express + Prisma, PostgreSQL, FastAPI, Redis + BullMQ, Docker Compose, Vitest and Pytest.

## Quick start (Windows PowerShell)

```powershell
Copy-Item .env.example .env
# Edit .env and replace JWT_ACCESS_SECRET and JWT_REFRESH_SECRET with unique random strings (32+ chars).
docker compose up -d postgres redis analytics
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
```

In separate terminals from the repository root:

```powershell
npm run dev:api
npm run dev:web
npm run dev:worker
```

Open frontend `http://localhost:3000`, API health `http://localhost:3001/api/v1/health`, FastAPI docs `http://localhost:8000/docs`.

Demo login: `demo@fincore.local` / `DemoPassword123!`.

## Financial safety
Wallet balances are derived from immutable-style ledger entries, not stored as a mutable balance field. A transfer posts a debit and credit in one database transaction, uses Decimal values and requires an idempotency key. This is a learning implementation, not production-ready banking software. Review `docs/architecture.md`, `docs/security-notes.md` and `docs/assessment-matrix.md` before relying on any feature.

## Documentation
- `docs/architecture.md` — service boundaries and ledger invariants
- `docs/assessment-matrix.md` — honest status of all 15 assessments
- `docs/security-notes.md` — security gaps and safe-use boundaries
- `docs/runbook.md` — setup, checks and operations

## Current limitations
MFA, refresh-token rotation, full beneficiary/payment-intent/refund/reversal/dispute/statement workflows, signed provider webhooks, full reconciliation, comprehensive concurrency/replay tests, complete CI/CD and production deployment are not yet implemented. See the assessment matrix.
