# Changelog

All notable changes to Masthead are documented here.
Format based on [Keep a Changelog](https://keepachangelog.com); versioning: SemVer.

## [1.0.0] — 2026-09-07

### Added — Core
- Content state machine with 18 explicit states and a single legal-transition
  table; LLM output can never drive transitions.
- Version-specific human approval (approving v4 never approves v5) with
  approval events (post, version, timestamp, user).
- Publication outbox with deterministic idempotency keys
  (`post:version:platform`) enforced at the DB level and pre-flight.
- Global kill switch (`PUBLISHING_ENABLED` env + runtime toggle), checked
  immediately before every publish call.
- Emergency-safety fail-closed rules: ambiguous state ⇒ BLOCKED, never guessed.

### Added — AI
- NVIDIA NIM client (OpenAI-compatible) with timeouts, bounded exponential
  backoff, usage accounting, JSON structured-output repair pass.
- Configurable per-role models (research / writer / critic / analytics / embedding).
- Research pipeline: originality-seeking discovery, claim ledger (5 claim
  types, FACT requires source URL + evidence), strategize gate.
- Generation pipeline: voice-profile-driven drafting, per-platform variants.
- Quality engine: 10 independent critics (3 deterministic, 7 LLM-evidence);
  application code owns the pass/fail policy, fail-closed.
- Anti-slop engine and originality engine (trigram Jaccard + hook/angle reuse).

### Added — Platform
- Deterministic X validator (weighted characters, t.co=23, CJK×2, thread rules)
  and Threads validator (500 chars) — LLMs never count characters.
- Buffer GraphQL adapter behind a `Publisher` interface; HTTP 200 with error
  envelope is a failure; typed AUTH/RATE_LIMIT/CHANNEL/PROVIDER errors.
- Durable scheduler (PostgreSQL-backed) with retryable outbox processing.
- BullMQ queue with stalled-job recovery, queue-size protection, DB mirroring.
- Analytics snapshots (append-only, 1h/6h/24h/48h/7d; unavailable ≠ fabricated)
  and weekly strategy reports (recommend-only).

### Added — Product
- Next.js 16 dashboard: overview, review queue, post version inspector,
  scheduling, settings, voice editor, integration probes, kill switch UI.
- Custom auth: bcrypt, DB-backed revocable sessions, brute-force throttling,
  first-run /setup (never image-baked credentials), password change revokes
  all sessions.
- `/api/health`, `/api/ready`; structured logging with secret redaction.
- `scripts/doctor.sh`, `scripts/backup.sh`, `scripts/restore.sh`,
  `scripts/admin-create.ts`.
- Docker Compose stack (web/worker/scheduler/postgres/redis; DB+queue internal
  only) with versioned Prisma migrations applied on start.

### Added — Project
- 41 unit tests covering the safety-critical core; ESLint clean.
- Full documentation set: README, INITIAL_AUDIT, API_COMPATIBILITY, DEPLOYMENT,
  OPERATIONS, DECISIONS, CONTRIBUTING, SECURITY, CI + issue/PR templates.

### Decisions
- MIT license chosen for the initial public release (flagged decision —
  see docs/DECISIONS.md).
