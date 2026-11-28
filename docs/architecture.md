# FinCore architecture

## Service ownership
- **Express + PostgreSQL** is the system of record for users, wallets, ledger accounts, ledger transactions, ledger entries, transfers, disputes, refresh sessions, audit events and webhook deduplication records.
- **FastAPI** owns stateless fee/risk calculations. It does not own or persist authoritative financial balances.
- **Redis/BullMQ worker** owns retryable asynchronous task execution. Jobs must be idempotent; financial writes remain in the Express/PostgreSQL domain.
- **Next.js** is the presentation layer and never makes authoritative balance or authorization decisions.

## Transfer invariant
For each wallet-to-wallet transfer, create exactly two entries in one PostgreSQL transaction: debit source and credit destination, with equal positive amounts and the same currency. The transaction is committed only after validation and balance checks. The idempotency key is unique. Use SERIALIZABLE isolation and retry serialization failures at the request boundary with the same idempotency key. A production implementation should use account-level row/advisory locking or a dedicated balance projection updated atomically, plus a tested bounded retry policy.

## Money
Persist money as PostgreSQL `NUMERIC(20,2)` / Prisma `Decimal`; never use JavaScript `number` for financial arithmetic. API amount inputs are decimal strings. Currency exponent/rounding policy must be explicit before adding non-two-decimal currencies.

## Trust boundaries
Browser -> Express (JWT + resource authorization) -> PostgreSQL. Express -> FastAPI uses a service token. Provider webhooks must be signature-verified against raw request bytes, timestamp-checked, deduplicated by provider event ID and processed idempotently before any financial posting.

## Current implementation boundary
This repository is an educational starter implementation. It includes a working local ledger-transfer core, basic JWT access authentication, synthetic demo seed data with a balanced platform-counterparty opening entry, a FastAPI fee/risk service, and a BullMQ worker skeleton. It is not a production banking system. MFA, refresh-token rotation/revocation, robust ledger locking/retry, provider signature verification, settlement reconciliation, refunds/reversals, disputes workflows, statement generation, production deployment, secrets management and comprehensive security/end-to-end testing remain explicit implementation work.
