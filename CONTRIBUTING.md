# Contributing to Masthead

Thanks for helping make self-hosted AI publishing safer and better. This guide
gets you from clone to merged PR.

## Development setup

```bash
git clone https://github.com/Bilal140202/masthead.git
cd masthead
bun install

# Zero-dependency demo profile (SQLite — no Postgres/Redis needed for UI work):
cp .env.example .env
# set: APP_SECRET=<random>, DATABASE_URL=file:./db/demo.db, and add NIM keys
# if you want to exercise AI flows
bun run db:push:demo
bun run dev            # http://localhost:3000
```

For full-stack work (queue, worker, scheduler) use the real stack:
`docker compose up -d postgres redis` and point `DATABASE_URL`/`REDIS_URL`
at them.

## Golden rules (enforced in review)

1. **Safety code stays deterministic.** State transitions, platform limits,
   idempotency and publish gating live in `src/lib/core/*` — never in prompts,
   never in LLM output handling.
2. **Fail closed.** Missing data or unknown provider behavior must block
   publishing, never guess.
3. **Every PR that touches the state machine, validators, idempotency or
   anti-slop engine must include tests.** Run `bun run test` and `bun run lint`.
4. **No new phone-home.** Any PR adding network calls must document every
   external endpoint in `docs/API_COMPATIBILITY.md`.
5. **No secrets in code, logs or fixtures.**

## Branches & commits

- `feat/...` features, `fix/...` fixes, `docs/...` docs, `security/...` for
  anything sensitive.
- Keep commits focused; reference issues like `(#12)`.

## Testing

```bash
bun run test          # unit tests (vitest)
bun run lint          # eslint
bun run build         # production build must succeed
```

Integration tests that hit live providers are manual by design:
Settings → *Test integration* against your own keys. CI never publishes.

## PR checklist

- [ ] Tests added/updated and green
- [ ] `bun run lint` clean
- [ ] Docs updated (README / docs/*) if behavior changed
- [ ] No new external endpoints, or they're documented
- [ ] Safety-relevant changes flagged in the PR description
