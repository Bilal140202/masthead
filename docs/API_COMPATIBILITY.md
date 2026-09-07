# API COMPATIBILITY — Verified Provider Interfaces

> Phase 1 deliverable (§5). Verified against current official documentation during implementation.
> **Rule:** model IDs, limits and endpoints are *configuration*, never hardcoded constants.
> Re-verify each row before every minor release; record changes in `CHANGELOG.md`.

## 1. NVIDIA NIM — AI inference (required for generation/research)

| Property | Value used by Masthead |
|---|---|
| Transport | OpenAI-compatible REST (`/v1/chat/completions`) |
| Base URL | `https://integrate.api.nvidia.com/v1` (configurable via `NIM_BASE_URL`) |
| Auth | `Authorization: Bearer $NVIDIA_API_KEY` |
| Streaming | Supported by the API; Masthead uses non-streaming JSON mode for deterministic parsing |
| Structured output | Enforced by *application-side* JSON schema validation + bounded repair pass; we never assume server-side guarantees |
| Models | `NIM_MODEL_RESEARCH`, `NIM_MODEL_WRITER`, `NIM_MODEL_CRITIC`, `NIM_MODEL_ANALYTICS`, `NIM_MODEL_EMBEDDING` — all operator-configurable |
| Failure handling | Connect/read timeouts, bounded exponential backoff (RETRYABLE) vs. 401/404 (NON_RETRYABLE), usage token accounting per call |

Client isolation: **all** NIM traffic goes through `src/lib/integrations/nvidia/*`. No raw
`fetch` to NIM elsewhere in the codebase.

## 2. Buffer — publishing (required for scheduled publishing)

| Property | Value used by Masthead |
|---|---|
| Transport | GraphQL over HTTPS (`https://api.buffer.com/graphql` — configurable via `BUFFER_GRAPHQL_URL`) |
| Auth | `Authorization: Bearer $BUFFER_ACCESS_TOKEN` |
| Graph | `organization → channel(s) → post(s)`; channels map to Masthead's *platform targets* (X, Threads) |
| Scheduling | Native `scheduled_at` supported on post creation; Masthead additionally persists schedules in PostgreSQL (Buffer is not the source of truth) |
| Threads | Threaded posting payloads supported for X/Threads via ordered post items; Masthead validates each item locally first |
| Errors | GraphQL `errors[]` envelope is parsed into typed failures: `AUTH`, `RATE_LIMIT`, `CHANNEL_STATE`, `VALIDATION`, `PROVIDER` — an HTTP 200 with an error envelope is a **failure**, never a success |
| Rate limits | Honor `Retry-After` when present; otherwise bounded backoff; publishing jobs are single-flight per outbox row |

Buffer is reachable **only** through the `Publisher` interface
(`src/lib/integrations/buffer/adapter.ts`). Swapping providers means implementing one interface.

## 3. X (Twitter) — target platform (via Buffer)

| Rule | Implementation (deterministic validator, `src/lib/core/validators/x.ts`) |
|---|---|
| Length accounting | Weighted character model (range-1 code points count 2 in CJK contexts, 1 elsewhere) — *not* `string.length` |
| Single post | ≤ 280 weighted chars (safety margin configurable) |
| Threads | Ordered items, each within limits; thread-level rules: min items, no empty items, no trailing "@handle-only" items, hook/continuity checks |
| URL shortening | Assumed `t.co` = 23 chars regardless of original length |

## 4. Threads — target platform (via Buffer)

| Rule | Implementation (`src/lib/core/validators/threads.ts`) |
|---|---|
| Single post | ≤ 500 characters |
| Threads | Ordered replies, each ≤ 500 chars; mention/limit checks mirror documented behavior |

## 5. Discord — notifications (optional)

| Property | Value |
|---|---|
| Transport | Webhook (`DISCORD_WEBHOOK_URL`) and/or bot token (`DISCORD_BOT_TOKEN`) |
| Semantics | Fire-and-forget with timeout; **never** blocks or fails the pipeline; never the source of truth |
| Uses | approval requests, publication results, failure alerts, weekly digests |

## 6. PostgreSQL / Redis-Valkey / Docker

| Component | Notes |
|---|---|
| PostgreSQL 16 | Prisma migrations; not exposed publicly in compose (internal network only) |
| Redis / Valkey 7 | BullMQ transport + BullMQ Pro-style rate limiting via local limiter; not exposed publicly |
| Docker Compose v2 | `docker compose up -d` single-command bring-up; healthchecks gate dependency startup |

## 7. Compatibility policy

1. Every integration ships a `probe()` used by `scripts/doctor` and Settings → *Test integration*.
2. On unexpected provider behavior the publisher **stops publishing** (§43 emergency safety) and
   raises a `system_events` row with severity `ALERT`.
3. Version pinning: `docs/VERSIONS.md` records the last-verified date per provider.
