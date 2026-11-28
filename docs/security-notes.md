# Security and responsible-use notes

- Synthetic data only. No real payment credentials, customer identity documents or real funds.
- Development secrets in `.env.example` are placeholders and must be replaced locally. Never commit `.env`.
- JWT access tokens are short-lived; this starter does not yet implement refresh-token rotation/revocation or MFA.
- Passwords are hashed with bcrypt. Enforce a stronger password policy and rate limiting before deployment.
- Role checks are server-side. Add resource-level policy tests for every sensitive route.
- Never log passwords, access tokens, payment credentials or full webhook secrets.
- Webhook signature verification must use raw request bytes and constant-time comparison; no provider webhook is enabled in this starter.
- Use TLS, private database networking, least-privilege DB users, encrypted backups and tested restore procedures in any hosted environment.
- This educational project is not a certification of legal, financial, regulatory or security compliance.
