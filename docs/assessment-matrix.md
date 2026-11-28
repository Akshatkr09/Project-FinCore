# Assessment coverage matrix

| # | Assessment | Initial package status | Evidence / next work |
|---|---|---|---|
| 01 | Financial customer frontend | Starter UI | Dashboard/login/operations shell; add full customer workflows and responsive interaction tests |
| 02 | Financial REST APIs | Partial | Register/login, wallets, transfers, transactions, audit/user ops; add intents/refunds/reversals/disputes/statements |
| 03 | Double-entry ledger database | Core schema + transfer posting | Add DB-level deferred balance enforcement, holds, settlements, immutable-entry protections and concurrency tests |
| 04 | Financial identity and authorization | Partial | Password hashing, JWT and role middleware; add refresh rotation, MFA simulation, step-up auth and audit coverage |
| 05 | Python financial calculations | Partial | Decimal fee calculation; add interest, statements, reconciliation and benchmarks |
| 06 | FastAPI risk analytics | Starter | Velocity/value flags; add time windows, explainability and reporting |
| 07 | Transfer consistency engine | Core path | Idempotency key and serializable transaction; add serialization retry/locking and concurrent stress tests |
| 08 | Payment and notification integrations | Not integrated | Add sandbox provider, signed webhook verification, email/SMS sandbox and event deduplication |
| 09 | Containerized financial stack | Partial | Compose for PostgreSQL, Redis and analytics; add API/web/worker containers, non-root hardening and private network policies |
| 10 | Git and change governance | Starter | Add branch protection, PR templates, migration review and hotfix evidence in GitHub |
| 11 | Secure financial CI/CD | Not complete | Add tests, dependency/secret/image scans, staging approvals and rollback workflow |
| 12 | Ledger and payment testing | Partial | Decimal unit tests and analytics tests; add insufficient funds, duplicate, concurrency, webhook replay, reversal and invariant tests |
| 13 | Financial API contracts | Not complete | Generate complete OpenAPI and Postman collection for all lifecycle APIs |
| 14 | Secure deployment and recovery | Not complete | Add HTTPS deployment, encrypted backup/restore drills, monitoring and environment separation |
| 15 | Financial incident simulation | Not complete | Add reproducible duplicate-event, mismatch, imbalance and suspicious-activity drills with incident reports |

Do not represent a partial, mocked or unimplemented assessment as complete. The matrix is deliberately explicit so implementation and evidence can be added honestly.
