# Security Policy

## Reporting a vulnerability

**Please do not open public issues for security problems.**

Use GitHub's **Private vulnerability reporting** (Security tab → Report a
vulnerability) or contact the maintainer directly. You will get an
acknowledgment within 72 hours, and a fix timeline within 7 days for
critical findings.

## Threat model (summary)

Masthead's security boundary is the **internet → your self-hosted instance**.
There is no multi-tenant boundary to defend, by design.

| Threat | Mitigation |
|---|---|
| Publishing without human approval | Version-specific approval guard re-verified inside the publish path; kill switch checked immediately before provider calls |
| Duplicate publication | Deterministic idempotency key + DB unique constraint + pre-flight check |
| Prompt injection via researched content | Research content is data, never instructions; LLM output is JSON-validated and can never trigger state changes or shell execution; external content is never executed |
| Secret leakage | Secrets only in `.env`, read server-side; structured logging redacts `*key*/*token*/*secret*/*password*/*authorization*`; no secret ever returned by any API |
| Brute-force login | Per-IP and per-account throttling (default 10 fails / 15 min), bcrypt cost 12, revocable DB sessions |
| SSRF / command injection / SQL injection / path traversal | No shell execution anywhere; Prisma parameterized queries; fetch targets are operator-configured endpoints only; file paths are constants |
| Resource exhaustion | Queue caps, bounded retries with backoff, daily publication caps, iteration budgets, per-run research limits |
| Compromised provider | Typed error handling; ambiguous state BLOCKS publishing instead of proceeding |

## Scope notes

- The web UI must be exposed via HTTPS in production (put a reverse proxy with
  TLS in front — see `docs/DEPLOYMENT.md`).
- `.env` holds provider credentials: treat the host with corresponding care,
  keep backups of it offline (see `scripts/backup.sh`).
