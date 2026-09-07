#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# scripts/restore.sh — restore a backup produced by backup.sh (§44)
# Usage: ./scripts/restore.sh backups/<timestamp>
# ═══════════════════════════════════════════════════════════════════════════
set -euo pipefail

DIR="${1:?Usage: ./scripts/restore.sh backups/<timestamp>}"
[ -f "${DIR}/database.sql.gz" ] || { echo "No database.sql.gz in ${DIR}"; exit 1; }

echo "[masthead/restore] This will OVERWRITE the current database."
read -r -p "Type 'restore' to continue: " CONFIRM
[ "$CONFIRM" = "restore" ] || { echo "Aborted."; exit 1; }

echo "[masthead/restore] ensuring postgres is up..."
docker compose up -d postgres
sleep 3

echo "[masthead/restore] dropping and recreating ${POSTGRES_DB:-masthead}..."
docker compose exec -T postgres psql -U "${POSTGRES_USER:-masthead}" -d postgres -c \
  "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='${POSTGRES_DB:-masthead}' AND pid<>pg_backend_pid();" >/dev/null
docker compose exec -T postgres psql -U "${POSTGRES_USER:-masthead}" -d postgres -c \
  "DROP DATABASE IF EXISTS ${POSTGRES_DB:-masthead}; CREATE DATABASE ${POSTGRES_DB:-masthead};" >/dev/null

echo "[masthead/restore] restoring..."
gunzip -c "${DIR}/database.sql.gz" | docker compose exec -T postgres psql -U "${POSTGRES_USER:-masthead}" -d "${POSTGRES_DB:-masthead}" >/dev/null

echo "[masthead/restore] applying any newer migrations..."
docker compose run --rm web npx prisma migrate deploy

echo "[masthead/restore] restarting services..."
docker compose up -d

echo
echo "✅ Restore complete. Verify with: ./scripts/doctor.sh"
