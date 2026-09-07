# DECISIONS — architecture decision log

| # | Decision | Rationale | Status |
|---|---|---|---|
| 1 | **MIT license for v1.0.0** | The audit found no pre-existing license to preserve. MIT is the default for maximal OSS adoption; this is an explicit, flagged choice — the project owner may change it before any release they consider final. | Flagged for owner confirmation |
| 2 | **TypeScript end-to-end (Next.js web/api + tsx worker/scheduler)** | One language across all five services; shared domain code (state machine, validators) literally cannot drift between UI and workers. | Accepted |
| 3 | **PostgreSQL production + SQLite demo profile** | Spec mandates PostgreSQL; the SQLite profile (identical model shapes, no enums/Json columns) enables zero-dependency evaluation and this repo's sandboxed verification without weakening production guarantees. | Accepted |
| 4 | **Custom session auth instead of an auth framework** | The security boundary is one operator instance. DB-backed sessions give immediate revocation, password-change session invalidation and brute-force throttling without framework overhead. | Accepted |
| 5 | **BullMQ for the queue** | Stalled-job recovery, bounded backoff and rate limiting are release-blocking requirements (§22-23) that BullMQ provides natively on Redis/Valkey. | Accepted |
| 6 | **Status fields as validated strings, not DB enums** | Cross-provider schema compatibility (decision 3); validation lives in `src/lib/core/*` with compile-time literal types. | Accepted |
| 7 | **Buffer behind a `Publisher` interface** | Spec §35; isolates GraphQL schema drift and keeps provider swap to one file. | Accepted |
| 8 | **Metrics "unavailable" instead of zeros** | Spec §40 forbids fabricated metrics; the analytics pipeline records provider gaps as events. | Accepted |
| 9 | **English-only UI** | Open-source audience is international; English maximizes reach. i18n welcome via PRs. | Accepted |
| 10 | **No telemetry of any kind** | Spec §3/§48; also a marketing principle — the README's "No telemetry (ever)" badge is a verifiable claim. | Accepted, permanent |
