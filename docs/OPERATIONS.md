# OPERATIONS — backup, restore, recovery

## Backup

```bash
./scripts/backup.sh
# → backups/<timestamp>/{database.sql.gz, env.backup}
#   archive integrity is verified automatically
```

Schedule it (host cron, every night 03:00):

```
0 3 * * * cd /opt/masthead && ./scripts/backup.sh >> backup.log 2>&1
```

Copy the timestamped folder off-box occasionally (rsync to another machine or
object storage). `env.backup` contains secrets — encrypt off-box copies.

## Restore (same server)

```bash
./scripts/restore.sh backups/<timestamp>
./scripts/doctor.sh
```

## Move to a new server

1. Old server: `./scripts/backup.sh`, copy the folder to the new box.
2. New server: install Docker, clone Masthead, `cp .env.example .env`,
   restore `env.backup` into `.env` (update `APP_URL` / `POSTGRES_PASSWORD`
   if they change), `docker compose up -d postgres`.
3. `./scripts/restore.sh <backup-folder>`
4. `docker compose up -d && ./scripts/doctor.sh`

## Recover after disk failure / Docker failure

1. Recreate host + Docker; clone Masthead.
2. Restore `.env` from your off-box backup copy.
3. `docker compose up -d postgres`, then `./scripts/restore.sh <backup>`.
4. `docker compose up -d && ./scripts/doctor.sh`.

Worst case (no DB backup): Postgres data volume lost ⇒ drafts/history are
gone, but the system is stateless-without-data by design: reconfigure,
reconnect providers, and start publishing again. **Backups matter.**

## Routine commands

| Command | What it does |
|---|---|
| `./scripts/doctor.sh` | Full PASS/WARN/FAIL diagnosis with remediation |
| `docker compose logs -f worker` | Live pipeline logs (JSON lines) |
| `docker compose restart worker` | Restart a crashed worker (jobs requeue via stalled detection) |
| `docker compose exec web npx tsx scripts/admin-create.ts <email> <pw>` | Create first admin headlessly |
| `docker compose ps` / `docker stats` | Service + resource status |

## Understanding job recovery

- Worker crash mid-job ⇒ BullMQ marks the job stalled ⇒ automatically requeued
  (max 2 stall cycles, then FAILED for operator retry).
- Scheduler restart ⇒ zero state loss: schedules live in Postgres.
- Publish failure (retryable) ⇒ bounded exponential backoff; budget exhausted
  ⇒ post BLOCKED + Discord alert, never silent duplication.
