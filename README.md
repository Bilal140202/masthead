<div align="center">

# 🗞️ Masthead

### The open-source, self-hosted AI editorial desk for social publishing

**Research → Draft → Critique → *You approve* → Schedule → Publish**

Your server. Your keys. Your data. Nothing publishes without a human.

[![License: MIT](https://img.shields.io/badge/License-MIT-C2402A.svg?style=flat-square)](LICENSE)
[![Stars](https://img.shields.io/github/stars/Bilal140202/masthead?style=flat-square&color=C2402A)](https://github.com/Bilal140202/masthead/stargazers)
[![Docker](https://img.shields.io/badge/Docker-compose_up-191613.svg?style=flat-square&logo=docker)](docker-compose.yml)
[![Next.js](https://img.shields.io/badge/Next.js-16-black.svg?style=flat-square&logo=next.js)](https://nextjs.org)
[![Tests](https://img.shields.io/badge/Tests-41_passing-16a34a.svg?style=flat-square)](#development)
[![No telemetry](https://img.shields.io/badge/Telemetry-none_(ever)-6b7280.svg?style=flat-square)](#privacy)

</div>

---

```bash
git clone https://github.com/Bilal140202/masthead.git
cd masthead && cp .env.example .env && nano .env
docker compose up -d
open http://localhost:3000
```

> **That's the whole install.** Five containers, one command, zero dependencies on us.

## What is this?

Masthead is an **autonomous-but-never-unattended** social publishing system. It uses AI (NVIDIA NIM) to find things worth saying, drafts platform-native posts in your voice, puts them through a 10-critic quality gate — and then **stops and waits for you**. You approve, iterate with instructions, schedule, and Masthead publishes through your own Buffer account to X and Threads.

It is the anti-SaaS: there is no hosted version, no account on our servers, no centralized database, and no phone-home. When you run Masthead, **you** are the platform.

**Who it's for:** developers, indie makers, researchers and operators who want AI-assisted social presence without (a) pasting their content and API keys into someone else's cloud, or (b) letting a bot post garbage under their name.

## How it works

```
 RESEARCH          STRATEGIZE       DRAFT              CRITIQUE (10 critics)
 ┌──────────┐      ┌──────────┐     ┌──────────┐       ┌────────────────────┐
 │ Claim    │ ───▶ │ Original │ ───▶│ X +      │ ────▶ │ anti-slop · facts  │
 │ ledger   │      │ angles   │     │ Threads  │       │ voice · hooks · …  │
 │ sources  │      │ only     │     │ variants │       │ code decides: FAIL │
 └──────────┘      └──────────┘     └──────────┘       └─────────┬──────────┘
                                                                 │
      ┌──────────────────────────────────────────────────────────┘
      ▼
 ┌──────────────┐   iterate with    ┌──────────┐   schedule   ┌────────────┐
 │ WAITING FOR  │ ◀── instructions ─│ Version  │              │ Idempotent │
 │ YOUR APPROVAL│ ─────────────────▶│ history  │ ───────────▶ │ OUTBOX →   │
 │ (every time) │                   │ preserved│              │ Buffer → 🌍 │
 └──────────────┘                   └──────────┘              └────────────┘
```

The AI proposes. **Application code decides.** Prompts never control state, never count characters, and never pull the trigger on publishing.

## Non-negotiable design rules

| Rule | How it's enforced |
|---|---|
| 🖐️ **No publishing without explicit human approval** | Approval is a DB-recorded, version-specific event. Approving v4 does **not** approve v5. Re-verified immediately before every publish call. |
| 🔌 **Global kill switch** | `PUBLISHING_ENABLED=false` blocks every publish path; research and drafting keep working. |
| 🔁 **Duplicate-proof publishing** | Deterministic idempotency key `(post, version, platform)` enforced by a DB unique constraint *and* a pre-flight check. |
| 🚫 **Anti-slop** | Deterministic rules + LLM critics kill fake enthusiasm, forced CTAs, engagement bait and "In today's fast-paced world…" |
| 🧾 **No fabricated facts** | Every `FACT` claim needs a source URL and evidence. AI-generated "personal experiences" are rejected outright. |
| 📏 **LLMs never count characters** | X weighted-character model (t.co = 23, CJK = 2) and Threads 500-char limits enforced by deterministic validators. |
| 🛑 **Fail closed** | Ambiguous provider state, failed validation, exhausted retries → the post is BLOCKED, not guessed through. |

## Architecture

Five containers on an internal Docker network. Only the web UI is exposed.

| Service | Role | Exposed? |
|---|---|---|
| **web** | Next.js 16 dashboard, API, approvals, health endpoints | `:3000` (or your reverse proxy) |
| **worker** | BullMQ consumer: research, drafting, critics, publishing | ❌ internal |
| **scheduler** | Durable DB-backed schedules, retries, weekly reports | ❌ internal |
| **postgres** | Every draft, claim, approval, schedule and snapshot | ❌ internal |
| **redis** | Queue transport with stalled-job recovery | ❌ internal |

```
 you@vps:~$ docker compose ps
 NAME        STATUS          PORTS
 web         Up (healthy)    0.0.0.0:3000->3000
 worker      Up (healthy)    internal
 scheduler   Up (healthy)    internal
 postgres    Up (healthy)    internal only
 redis       Up (healthy)    internal only
```

Runs comfortably on a **1 vCPU / 1 GB RAM** VPS (Oracle Cloud free tier works). AI inference is remote (NIM) — no GPU needed.

## Requirements

- Linux with **Docker** + **docker compose v2** (VPS, home server, whatever)
- ~1 GB RAM free, ~2 GB disk
- API keys you own (below)

## Installation

```bash
git clone https://github.com/Bilal140202/masthead.git
cd masthead
cp .env.example .env
nano .env          # set your keys (see next section)
docker compose up -d
./scripts/doctor.sh   # PASS/WARN/FAIL diagnosis of your install
```

Then open `http://localhost:3000` — the first-run screen creates your admin account (bcrypt-hashed, stored in *your* database, never in images).

<details>
<summary><b>Provider setup — where to get each key</b></summary>

| Key | Required | Get it from |
|---|---|---|
| `NVIDIA_API_KEY` | ✅ yes (AI) | [build.nvidia.com](https://build.nvidia.com) → any model → "Get API Key" |
| `BUFFER_ACCESS_TOKEN` | for publishing | [Buffer developers](https://buffer.com/developers) → create app → OAuth/token |
| `BUFFER_X_CHANNEL_ID` / `BUFFER_THREADS_CHANNEL_ID` | for publishing | Buffer → connected channels (see `docs/API_COMPATIBILITY.md`) |
| `DISCORD_WEBHOOK_URL` | optional | Discord → channel settings → Integrations → Webhooks |
| `APP_SECRET` | ✅ yes | `openssl rand -hex 48` |

Without Buffer, everything works except publishing — drafts queue up and wait. Without Discord, everything works; you just don't get pings.
</details>

## First run

1. `docker compose up -d` → open the app → create your admin
2. Run `./scripts/doctor.sh` — every check should be PASS or a WARN you understand
3. Settings → **Test integration** for NVIDIA NIM / Buffer / Discord
4. Settings → tune your **voice profile** (tone, humor, forbidden patterns…)
5. Dashboard → **Run research** 🎉
6. A few minutes later: your first draft waits in **Review queue**. Approve it, iterate on it, or reject it.

## Usage

- **Review queue** — quality-passed drafts with critic evidence, claim ledger and platform-validated variants. Approve / Iterate ("make the hook stronger", "less explanatory") / Reject.
- **Scheduling** — pick a time and platforms. Schedules live in PostgreSQL and survive restarts, crashes and redeploys.
- **Kill switch** — one click in the navbar (or `PUBLISHING_ENABLED=false` in `.env`). Publishing blocks instantly, everywhere.
- **Analytics** — append-only metric snapshots (1h/6h/24h/48h/7d) for everything the provider exposes. Missing metrics are recorded as *unavailable*, never invented. Weekly strategy reports *recommend* — they never silently rewrite anything.

## Backup, restore, update

```bash
./scripts/backup.sh                 # dumps DB + config, verifies archive
./scripts/restore.sh backups/<ts>   # restores, migrates, restarts
./scripts/doctor.sh                 # verify health after anything

# Update from GitHub:
git pull
docker compose build
docker compose up -d                # migrations apply automatically
./scripts/doctor.sh
```

Full runbooks (new server migration, disk-failure recovery): **[docs/OPERATIONS.md](docs/OPERATIONS.md)**.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `docker compose up` fails on missing vars | You skipped a required field in `.env` — `./scripts/doctor.sh` names it |
| Login says "Too many attempts" | Brute-force protection (10 tries / 15 min per IP). Wait, or restart `web` |
| Research runs but no drafts appear | `docker compose logs -f worker` — usually an invalid `NVIDIA_API_KEY` |
| Post stuck in `BLOCKED` | Read the failure reason on the post page → fix → **Retry** |
| Publishing never happens | Kill switch on? Buffer channel IDs set? `Settings → Test integration` |
| Queue unreachable | Redis container down: `docker compose up -d redis && docker compose logs redis` |

## Security & privacy

- **No telemetry. No callbacks. No "anonymous" anything.** Verify it: the codebase contains zero calls to any project-owner endpoint.
- Secrets live only in your `.env`, read server-side only; logs auto-redact keys/tokens/cookies.
- DB-backed sessions with immediate revocation, bcrypt (cost 12) hashes, per-IP + per-account brute-force throttling.
- Postgres/Redis are unreachable from the outside world; only `web` binds a port.
- Hardening checklist and disclosure policy: **[SECURITY.md](SECURITY.md)**.

## Development

```bash
bun install
cp prisma/schema.demo.prisma prisma/   # zero-dependency demo profile (SQLite)
cp .env.example .env && nano .env      # APP_SECRET + any DATABASE_URL
bun run db:push:demo
bun run dev                            # http://localhost:3000
bun run test                           # 41 unit tests on the safety core
bun run lint
```

Full contributor guide: **[CONTRIBUTING.md](CONTRIBUTING.md)**.

## Project docs

| Doc | Contents |
|---|---|
| [docs/INITIAL_AUDIT.md](docs/INITIAL_AUDIT.md) | Repository forensics + reuse decisions |
| [docs/API_COMPATIBILITY.md](docs/API_COMPATIBILITY.md) | Verified provider interfaces (NIM, Buffer GraphQL, X, Threads) |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | First-run, updates, resource sizing |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | Backup/restore/recovery runbooks |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Architecture decision log |

## Contributing

Issues and PRs welcome — good first issues are labeled. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md). If Masthead saves you from a SaaS subscription, a ⭐ helps other people find it.

## License

[MIT](LICENSE) — © 2026 Masthead Contributors. Use it, fork it, run a business on it.

<div align="center">
<br/>
<sub>Built for people who read the source code. That's the whole point.</sub>
</div>

---

Built and maintained with help from [Muse](https://muse.ai/join), my personal AI agent — try it via my invite (referral code `1RPZ2J`; redeem in Settings within 48 hours of joining and we both get 1 billion Muse tokens).
