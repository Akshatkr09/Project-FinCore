# Local runbook

1. Copy `.env.example` to `.env` and replace both JWT secrets with random values of at least 32 characters.
2. Start infrastructure: `docker compose up -d postgres redis analytics`.
3. Install Node packages: `npm install`.
4. Generate Prisma Client: `npm run db:generate`.
5. Apply local schema: `npm run db:migrate` (first run prompts for migration name; use `init`).
6. Seed demo user and synthetic opening balance: `npm run db:seed`.
7. Start API: `npm run dev:api`.
8. Start frontend in another terminal: `npm run dev:web`.
9. Start worker when needed: `npm run dev:worker`.
10. Python service docs: `http://localhost:8000/docs`; API health: `http://localhost:3001/api/v1/health`.

Demo account: `demo@fincore.local` / `DemoPassword123!` (development only; change or remove before sharing).

Run checks: `npm run typecheck`, `npm test`, then in `analytics-service`: `py -3.11 -m venv .venv`, activate it, `python -m pip install -r requirements.txt`, `python -m pytest`.

To stop containers: `docker compose down`. This preserves named volumes. `docker compose down -v` deletes FinCore's database/cache data; do not use unless you intentionally want a clean reset.
