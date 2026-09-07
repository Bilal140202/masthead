#!/bin/sh
# Masthead entrypoint: versioned migrations run BEFORE any service starts (§45).
set -e

echo "[masthead] applying database migrations..."
npx prisma migrate deploy

case "$1" in
  web)
    echo "[masthead] starting web/api on :${PORT:-3000}"
    exec node .next/standalone/server.js
    ;;
  worker)
    echo "[masthead] starting worker"
    exec npx tsx services/worker/index.ts
    ;;
  scheduler)
    echo "[masthead] starting scheduler"
    exec npx tsx services/scheduler/index.ts
    ;;
  *)
    exec "$@"
    ;;
esac
