# FinCore — Digital Wallet & Payment Processing Platform

> An educational full-stack wallet, ledger and payment-processing sandbox built with Next.js, TypeScript, Express, PostgreSQL, Prisma and FastAPI. **All funds and provider events are synthetic. This project is not a production banking or payment service.**

[![FinCore CI](https://github.com/Akshatkr09/Project-FinCore/actions/workflows/ci.yml/badge.svg)](https://github.com/Akshatkr09/Project-FinCore/actions/workflows/ci.yml)

**Repository:** https://github.com/Akshatkr09/Project-FinCore

---

## 1. About the project

FinCore is a learning project that demonstrates how a digital wallet application can organize users, wallets, transfers and financial records. It combines a customer-facing web interface with REST APIs, a relational database, a ledger-based transfer flow, sandbox payment/refund endpoints and a separate analytics service.

The main engineering focus is correctness of financial records: a wallet transfer is represented by debit and credit ledger entries, and the backend validates wallet ownership, status, currency and available funds before posting the transfer.

## 2. Features

### Customer-facing application

- User registration and login.
- Wallet listing and balance display.
- Wallet-to-wallet transfers.
- Beneficiary management.
- Transaction activity and pagination.
- Wallet statements and CSV export.
- Dispute submission and status viewing.

### Backend and operations APIs

- REST API with request validation.
- JWT access-token authentication and role-based route restrictions.
- Double-entry ledger transfer posting.
- Idempotency-key support for transfer requests.
- Payment intent creation and confirmation in sandbox mode.
- Full or partial refund records using compensating ledger entries.
- HMAC-SHA256 signed sandbox webhook endpoint with duplicate event detection.
- Operations endpoints for audit events, user listing, risk alerts, reconciliation runs and service health.

### Analytics and supporting services

- FastAPI health and readiness endpoints.
- Decimal-based fee calculation.
- Basic transaction velocity/value risk indicators.
- PostgreSQL for persistent application data.
- Redis and a BullMQ worker skeleton for asynchronous job processing.
- Docker Compose for local PostgreSQL, Redis and analytics services.

> Feature note: the sandbox webhook verifies and records event delivery; it is not a full external payment-provider integration. Reconciliation compares supplied sandbox events with internal transfer records and does not initiate settlement. The worker currently contains starter job handlers rather than a complete production job pipeline.

## 3. Technology stack

| Area | Technology | Role |
|---|---|---|
| Frontend | Next.js, React, TypeScript | Web application and dashboard |
| Backend | Node.js, Express, TypeScript | REST APIs and business logic |
| Database | PostgreSQL | Persistent application and ledger data |
| ORM | Prisma | Schema, migrations and database access |
| Authentication | bcrypt, JWT | Password hashing and access tokens |
| Analytics | Python, FastAPI, Pydantic | Fee calculations and basic risk indicators |
| Queue infrastructure | Redis, BullMQ | Supporting asynchronous job execution |
| Local infrastructure | Docker Compose | Runs PostgreSQL, Redis and analytics |
| Quality | Vitest, Pytest, TypeScript | Automated tests and type checking |
| Version control | Git, GitHub Actions | Source control and CI checks |

## 4. Architecture

```mermaid
flowchart TD
    U[Customer / Operations User] --> WEB[Next.js Frontend\nlocalhost:3000]
    WEB --> API[Express REST API\nlocalhost:3001/api/v1]
    API --> DB[(PostgreSQL\nlocalhost:5433)]
    API --> REDIS[(Redis\nlocalhost:6380)]
    API --> ANA[FastAPI Analytics\nlocalhost:8001]
    REDIS --> WORKER[BullMQ Worker]
```

### Component responsibilities

- **Next.js frontend:** presents the user interface and calls backend APIs. The server remains responsible for authorization and financial decisions.
- **Express API:** authenticates users, validates requests and runs wallet, transfer, ledger and assessment workflows.
- **PostgreSQL:** stores users, wallets, ledger accounts, ledger transactions, ledger entries and related records.
- **FastAPI analytics:** performs stateless fee calculations and basic risk evaluation. It is not the source of truth for wallet balances.
- **Redis/BullMQ:** provides queue infrastructure for background work; the current worker is a starter implementation.

## 5. Ledger and transfer flow

FinCore uses a double-entry representation for wallet transfers. For a successful transfer of amount `A`:

1. The API validates the request and idempotency key.
2. It checks that the source wallet belongs to the authenticated user.
3. It checks that both wallets are active, use the same currency and that the source has sufficient funds.
4. Within a database transaction, it creates a ledger transaction and two ledger entries:
   - Debit `A` from the source wallet's ledger account.
   - Credit `A` to the destination wallet's ledger account.
5. It records the transfer and returns the result.

The two entries use the same amount and currency. Wallet balances are calculated from ledger entries rather than trusted as a separately mutable balance field. Money values use Prisma Decimal / PostgreSQL `NUMERIC(20,2)` rather than JavaScript floating-point arithmetic.

**Important implementation boundary:** idempotency keys are used on transfer and related sandbox flows, but request-fingerprint comparison and comprehensive concurrent retry/locking tests remain areas for improvement. Do not treat the current implementation as a production-grade ledger.

## 6. Main database models

| Model | Purpose |
|---|---|
| `User` | User identity, password hash and role |
| `Wallet` | Customer wallet and currency/status |
| `LedgerAccount` | Account associated with a wallet |
| `LedgerTransaction` | Financial transaction header/reference |
| `LedgerEntry` | Debit/credit posting lines |
| `Transfer` | Wallet transfer record |
| `Beneficiary` | Saved recipient wallet |
| `Dispute` | Customer dispute and status |
| `AuditEvent` | Operations/audit activity |
| `ProcessedWebhook` | Sandbox webhook deduplication |
| `PaymentIntent` | Internal sandbox payment request |
| `Refund` | Compensating refund record |
| `RiskAlert` | Operations risk-alert record |
| `ReconciliationRun` | Sandbox reconciliation summary |
| `RefreshToken` | Refresh-token data model (rotation/revocation flow is not fully implemented) |

The Prisma schema is located at `backend/prisma/schema.prisma`.

## 7. API overview

All Express routes are mounted under `/api/v1`. Authenticated routes require a bearer access token unless otherwise noted. Operations routes also enforce role restrictions.

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/health` | API health check; no login required |
| `POST` | `/auth/register` | Register a customer and create a wallet |
| `POST` | `/auth/login` | Obtain an access token |
| `GET` | `/me` | Current user profile |
| `GET` / `POST` | `/wallets` | List or create wallets |
| `POST` | `/transfers` | Create a wallet transfer; requires `Idempotency-Key` |
| `GET` | `/transactions` | Basic transaction history |
| `GET` / `POST` / `DELETE` | `/beneficiaries` | List, add or remove beneficiaries |
| `GET` | `/activity` | Filtered and paginated activity |
| `GET` | `/statements` | Ledger-derived statement JSON |
| `GET` | `/statements.csv` | CSV statement export |
| `GET` / `POST` | `/disputes` | List or submit disputes |
| `PATCH` | `/disputes/:id/status` | Operations dispute status update |
| `POST` | `/payment-intents` | Create sandbox payment intent; requires `Idempotency-Key` |
| `POST` | `/payment-intents/:id/confirm` | Confirm sandbox payment intent |
| `POST` | `/transfers/:id/refunds` | Create full/partial refund; requires `Idempotency-Key` |
| `POST` | `/webhooks/sandbox` | Verify and record signed sandbox event |
| `GET` / `PATCH` | `/ops/risk-alerts` | Operations risk-alert listing/update |
| `GET` / `POST` | `/ops/reconciliation` | View or run sandbox reconciliation |
| `GET` | `/ops/audit` | Operations audit events |
| `GET` | `/ops/users` | Operations user listing |
| `GET` | `/ops/health` | Operations summary counts |

The analytics service is exposed separately on port `8001`:

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/health` | Service health |
| `GET` | `/ready` | Readiness check |
| `POST` | `/v1/fees` | Decimal fee calculation; requires `x-service-token` |
| `POST` | `/v1/risk/velocity` | Basic velocity/value risk indicators; requires `x-service-token` |

Interactive FastAPI documentation: `http://localhost:8001/docs`.

## 8. Local setup (Windows PowerShell)

### Prerequisites

- Windows 10/11 with PowerShell.
- Node.js 22 and npm.
- Python 3.11.
- Docker Desktop with Docker Compose.
- Git.

### Step 1 — Clone and install

```powershell
git clone https://github.com/Akshatkr09/Project-FinCore.git
cd Project-FinCore
npm install
```

### Step 2 — Configure environment

```powershell
Copy-Item .env.example .env
notepad .env
```

For local development, check the configured ports and URLs. Replace the example JWT secrets with your own random development-only values. Keep `.env` private; it must not be committed to Git. The example analytics tokens are local sandbox defaults and must not be reused in a deployed environment.

### Step 3 — Start infrastructure

```powershell
docker compose up -d postgres redis analytics
docker compose ps
```

The Compose file binds these local ports:

- PostgreSQL: `127.0.0.1:5433`
- Redis: `127.0.0.1:6380`
- Analytics: `127.0.0.1:8001`

### Step 4 — Prepare the database

```powershell
npm run db:generate
npm run db:migrate
npm run db:seed
```

Run migrations against your own local development database. Do not use destructive database reset commands on a database containing data you need to keep.

### Step 5 — Start the application

Open separate PowerShell windows, all from the repository root.

**Terminal 1 — Backend API**

```powershell
cd C:\Project-FinCore
npm run dev:api
```

**Terminal 2 — Frontend**

```powershell
cd C:\Project-FinCore
npm run dev:web
```

**Terminal 3 — Worker (optional for the current demo)**

```powershell
cd C:\Project-FinCore
npm run dev:worker
```

Open:

- Frontend: http://localhost:3000
- API health: http://localhost:3001/api/v1/health
- Analytics health: http://localhost:8001/health
- Analytics API docs: http://localhost:8001/docs

### Demo account

The seeded development account is:

- **Email:** `demo@fincore.local`
- **Password:** `DemoPassword123!`

This account is for local demonstration only. Do not use these credentials in a public or deployed environment.

## 9. Tests and verification

Run the Node/TypeScript checks from the repository root:

```powershell
npm run typecheck
npm test
npm run build --workspaces --if-present
```

Validate the Prisma schema:

```powershell
npx prisma validate --schema backend/prisma/schema.prisma
```

Run the Python analytics tests:

```powershell
cd C:\Project-FinCore\analytics-service
py -3.11 -m pip install -r requirements.txt
py -3.11 -m pytest -v
```

Return to the repository root for the end-to-end sandbox verification script:

```powershell
cd C:\Project-FinCore
powershell -ExecutionPolicy Bypass -File .\scripts\Invoke-FinCore-FinalVerification.ps1
```

The verification script is intended to create a small sandbox payment, confirm it, repeat confirmation to check replay handling, refund the test transfer, check that wallet balances are restored, and submit/replay a signed sandbox webhook. Review its generated report and terminal output. Report a check as passed only when it completes successfully in your environment.

## 10. Continuous integration

The GitHub Actions workflow is located at `.github/workflows/ci.yml` and runs on pushes and pull requests targeting `main`.

The current workflow includes:

- Node.js dependency installation and Prisma Client generation.
- TypeScript type checking.
- Backend and worker automated tests.
- Python dependency installation and analytics-service Pytest tests.

This is a basic CI workflow. It does not yet represent a complete secure CI/CD pipeline with dependency/security scans, deployment approvals, staging validation or automated rollback.

## 11. Project structure

```text
Project-FinCore/
├── .github/
│   └── workflows/ci.yml
├── analytics-service/
│   ├── app/
│   │   └── main.py
│   ├── tests/
│   ├── Dockerfile
│   └── requirements.txt
├── backend/
│   ├── prisma/
│   │   ├── migrations/
│   │   ├── schema.prisma
│   │   └── seed.ts
│   ├── src/
│   │   ├── assessment-routes.ts
│   │   ├── auth.ts
│   │   ├── ledger.ts
│   │   ├── routes.ts
│   │   └── server.ts
│   └── tests/
├── frontend/
│   └── src/app/
│       ├── dashboard/
│       ├── login/
│       └── operations/
├── worker/
│   └── src/
├── docs/
├── postman/
├── scripts/
│   └── Invoke-FinCore-FinalVerification.ps1
├── docker-compose.yml
├── .env.example
├── package.json
└── README.md
```

## 12. Security, limitations and responsible use

FinCore is an educational sandbox. Use synthetic funds and test data only. Do not connect real bank accounts, payment credentials or customer identity documents.

Current limitations and areas for further work include:

- Refresh-token rotation/revocation and multi-factor authentication are not fully implemented.
- Transfer idempotency should be strengthened with request-payload fingerprint checks.
- Database serialization retry/locking and high-contention concurrency tests need further work.
- The webhook endpoint is a signed sandbox receiver, not a complete provider integration; raw-body signature verification and event-to-payment state processing need hardening.
- The analytics service returns basic risk indicators; automated persistence and full risk workflows need further integration.
- The BullMQ worker is a starter skeleton; complete background job processing remains future work.
- Reconciliation is a sandbox comparison only and does not perform external settlement.
- The Docker Compose stack currently runs PostgreSQL, Redis and analytics; the API, frontend and worker are started separately during local development.
- Production deployment, TLS, managed secrets, monitoring, encrypted backups, restore drills and broader security testing require additional implementation.

The project does not claim banking, payment-network, legal, regulatory or security certification. See `docs/architecture.md`, `docs/assessment-matrix.md`, `docs/security-notes.md` and `docs/runbook.md` for additional implementation boundaries and operational notes.

## 13. Assessment and documentation

The repository includes supporting material such as architecture notes, an assessment coverage matrix, security notes, a local runbook, incident and recovery documentation, and a Postman collection. These documents describe the implemented scope and identify work that remains incomplete. A documented item should not be interpreted as a completed feature unless its implementation and test evidence are present.

## 14. Author

**Project:** FinCore — Digital Wallet and Payment Processing Platform  
**Repository:** https://github.com/Akshatkr09/Project-FinCore

---

*Built for educational and assessment purposes. Synthetic data only.*
