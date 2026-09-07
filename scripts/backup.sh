#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# scripts/backup.sh — backup, verification (§44)
# Dumps PostgreSQL + .env + .env uploads into ./backups/<timestamp>/
# Restore with: ./scripts/restore.sh backups/<timestamp>
# ═══════════════════════════════════════════════════════════════════════════
set -euo pipefail

STAMP=$(date +%Y%m%d-%H%M%S)
DIR="./backups/${STAMP}"
mkdir -p "$DIR"

echo "[masthead/backup] dumping database..."
docker compose exec -T postgres pg_dump -U "${POSTGRES_USER:-masthead}" "${POSTGRES_DB:-masthead}" \
  | gzip > "${DIR}/database.sql.gz"

echo "[masthead/backup] copying configuration..."
cp .env "${DIR}/env.backup"
chmod 600 "${DIR}/env.backup"

echo "[masthead/backup] verifying archive integrity..."
gzip -t "${DIR}/database.sql.gz" \
  && echo "[masthead/backup] archive OK" \
  || { echo "[masthead/backup] ARCHIVE CORRUPT"; exit 1; }

SIZE=$(du -h "${DIR}/database.sql.gz" | cut -f1)
echo
echo "✅ Backup complete: ${DIR}"
echo "   database: ${SIZE} (gzip verified)"
echo
echo "Restore on this or another server:"
echo "  1. docker compose up -d postgres"
echo "  2. ./scripts/restore.sh ${DIR}"
echo
echo "Move to a new server: copy the whole ${DIR} folder, install Masthead, then restore."
