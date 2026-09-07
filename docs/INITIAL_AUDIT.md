# INITIAL AUDIT — Repository Forensics

> Phase 0 deliverable. Written before any implementation, per the master build specification (§4).

## 1. Scope of the audit

The master prompt instructed a full forensic pass over the *actual repository* before changing
architecture: existing services, Docker configuration, database, environment configuration,
AI integrations, Buffer/Discord/X/Threads integrations, scheduler, worker system, tests,
documentation and deployment scripts.

## 2. Findings

| Area | Finding |
|---|---|
| Existing repository | **None.** The workspace contained only a placeholder `README.md` (generated output note) and no source tree, no `.git`, no history. |
| Existing architecture | None. Nothing to reuse, nothing to migrate. |
| Docker configuration | None present. Docker is also **not available in the build sandbox**, so the deployment stack is authored against Docker Engine / Compose v2 semantics and verified by review, not by a live run. |
| Database | None. Chosen per spec: PostgreSQL (production) with a SQLite *demo profile* used for zero-dependency local evaluation. Prisma is the data access layer for both. |
| AI integration | None. NVIDIA NIM selected per spec — OpenAI-compatible REST endpoint, verified against current official docs (see `docs/API_COMPATIBILITY.md`). |
| Buffer integration | None. Buffer's current developer platform exposes a **GraphQL** API (organizations → channels → posts, including scheduling and thread payloads). Implemented behind a `Publisher` adapter (see `docs/API_COMPATIBILITY.md`). |
| Discord integration | None. Implemented as optional webhook notifier + optional bot token, never a hard dependency. |
| X / Threads integrations | None. Publishing goes through Buffer; direct platform validators (character accounting, thread rules) are implemented locally and deterministic — they never trust the LLM. |
| Scheduler / workers | None. Implemented as dedicated long-running services (`services/worker`, `services/scheduler`) coordinated through Redis/Valkey (BullMQ), with all *authoritative* schedule state persisted in PostgreSQL. |
| Tests | None. Vitest unit suite added for the safety-critical core (state machine, validators, idempotency, anti-slop policy, originality similarity, claim ledger). |
| Documentation | None. Full operator/contributor documentation authored fresh. |
| License | No pre-existing license to preserve. **Flagged for the project owner**: the repository ships `MIT` as the default choice for a public OSS repo — this is an explicit decision recorded in `docs/DECISIONS.md` and can be changed before release. |

## 3. Consequences for architecture

Because this is a greenfield build, every component is authored directly against the master
specification instead of being refactored toward it:

1. **Self-hosted first**: single Docker Compose stack (`web/api`, `worker`, `scheduler`, `postgres`,
   `redis`). No SaaS tenancy, no telemetry, no phone-home.
2. **Safety is deterministic**: state machine, platform validators, idempotency keys and the kill
   switch live in plain application code — never inside prompts. LLMs propose; code decides.
3. **Graceful degradation**: Discord optional, Buffer/NVIDIA configured per-installation; the app
   starts and reports `PASS/WARN/FAIL` via `/api/health` and `scripts/doctor` even with providers
   missing.
4. **Small-server budget**: target ≈ 1 vCPU / 1–2 GB RAM idle-to-light load, dominated by the
   Next.js runtime; AI inference is remote (NIM), not local.

## 4. Reuse / rewrite / remove decisions

| Component | Decision |
|---|---|
| Next.js 16 + TypeScript scaffold | **Reuse** as the web/API layer (production-grade, matches build tooling). |
| shadcn/ui component library | **Reuse** for the operator dashboard. |
| Prisma | **Reuse** as data layer (migrations, both providers). |
| BullMQ + Redis/Valkey | **Add** for queue (stalled-job recovery, bounded retries, rate limiting). |
| Custom session auth | **Add** (DB-backed sessions, bcrypt hashes, brute-force throttling) instead of heavyweight auth frameworks — the security boundary is one operator instance. |
| Everything else in the spec | **Author new** (no legacy code to rewrite or remove). |

## 5. Risk register

| Risk | Mitigation |
|---|---|
| Buffer GraphQL schema drift | All Buffer calls isolated in `src/lib/integrations/buffer/*`; typed error envelope; `scripts/doctor` + Settings → "Test integration" probe. |
| NIM endpoint/model drift | Model IDs are configuration, not constants; OpenAI-compatible client with timeout/retry/usage accounting. |
| Sandbox cannot run Docker/Redis | Worker/scheduler code paths covered by unit tests; live verification documented for the operator in `docs/DEPLOYMENT.md`. |
| LLM counting characters | Prohibited by design — deterministic validators are the only gate to `SCHEDULED`. |
| Duplicate publication | Unique idempotency key `(post, version, platform)` enforced at the DB level and re-checked inside the publish job. |
