<!-- Title format: [TYPE] Short summary — TYPE ∈ BUG|SECURITY|RELIABILITY|UX|AI|DOCUMENTATION|DEVOPS|PERFORMANCE -->

## What does this PR change?

## Why?

## Safety review (required if applicable)
- [ ] Does NOT touch the state machine / approval guards (or changes are tested)
- [ ] Does NOT add external endpoints (or they're documented in docs/API_COMPATIBILITY.md)
- [ ] Fails closed: new failure paths BLOCK rather than guess
- [ ] No secrets in code, logs, or fixtures

## Verification
- [ ] `bun run test` green (added/updated tests for changed behavior)
- [ ] `bun run lint` clean
- [ ] `bun run build` succeeds
- [ ] Docs updated (README / docs/*) if user-facing

## Screenshots (UI changes)
