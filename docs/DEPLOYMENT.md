# DEPLOYMENT — first run, sizing, updates

## Recommended resources

| Deployment | Minimum | Comfortable |
|---|---|---|
| Web + worker + scheduler + Postgres + Redis | 1 vCPU / 1 GB RAM / 8 GB disk | 2 vCPU / 2 GB RAM / 20 GB SSD |
| Oracle Cloud Free Tier (A1 Flex) | works within free limits | ✅ |

AI inference runs on NVIDIA NIM (remote), so the host needs no GPU. Idle RAM
footprint is dominated by the Next.js runtime + Postgres.

Measure your own: `docker stats`.

## First run (step by step)

1. **Configure**
   ```bash
   cp .env.example .env
   nano .env        # APP_SECRET, POSTGRES_PASSWORD, NVIDIA_API_KEY, Buffer…
   ```
2. **Start**
   ```bash
   docker compose up -d        # migrations apply automatically on start
   ```
3. **Verify**
   ```bash
   ./scripts/doctor.sh         # PASS/WARN/FAIL per subsystem
   curl localhost:3000/api/ready
   ```
4. **Bootstrap the admin** — open `http://<host>:3000`, the /setup screen
   appears only while no admin exists. (Headless alternative:
   `docker compose exec web npx tsx scripts/admin-create.ts you@example.com 'S3cure-passphrase'`)
5. **Test integrations** — Settings → *Test integration* (NVIDIA / Buffer / Discord).
6. **Flip the switch** — Dashboard → *Run research*. The pipeline stops at
   WAITING_APPROVAL by design.

## Exposing to the internet

Put TLS in front (Caddy example):

```
masthead.example.com {
    reverse_proxy localhost:3000
}
```

Set `APP_URL=https://masthead.example.com` so approval links in Discord
notifications point to the right place. Postgres/Redis never need exposure.

## Updating from GitHub

```bash
git pull
docker compose build
docker compose up -d        # entrypoint runs: prisma migrate deploy
./scripts/doctor.sh
```

- Migrations are versioned; releases never ask you to hand-edit tables.
- Check `CHANGELOG.md` for breaking configuration changes before updating.
- Config backward compatibility: new vars ship with safe defaults; removed
  vars are called out in the changelog and logged at startup.

## Rollback

```bash
git checkout v<previous-tag>
docker compose build && docker compose up -d
```
Database migrations are forward-focused: restore a backup
(`scripts/restore.sh`) if a rollback crosses a schema change.
