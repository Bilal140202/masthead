#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# scripts/doctor — diagnostic tool (§54)
# Checks: environment, containers, database, queue, migrations, providers.
# Output: PASS / WARN / FAIL per check with actionable remediation.
# Usage:  ./scripts/doctor.sh            (on the host, with docker compose)
# ═══════════════════════════════════════════════════════════════════════════
set -u

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'
PASS=0; WARN=0; FAIL=0

ok()   { echo -e "${GREEN}[PASS]${NC} $1"; PASS=$((PASS+1)); }
warn() { echo -e "${YELLOW}[WARN]${NC} $1"; WARN=$((WARN+1)); }
bad()  { echo -e "${RED}[FAIL]${NC} $1"; FAIL=$((FAIL+1)); }

section() { echo; echo "── $1 ─────────────────────────────────────────"; }

section "Environment"
if [ -f .env ]; then
  ok ".env file present"
  for var in APP_SECRET NVIDIA_API_KEY POSTGRES_PASSWORD; do
    if grep -q "^${var}=..*" .env; then
      ok "$var is set"
    else
      if [ "$var" = "NVIDIA_API_KEY" ]; then
        warn "$var is empty — research/generation will fail until you add your NVIDIA NIM key"
      else
        bad "$var is empty — required. Fix: cp .env.example .env && nano .env"
      fi
    fi
  done
else
  bad ".env missing. Fix: cp .env.example .env && nano .env"
  echo; echo "Summary: ${PASS} passed, ${WARN} warnings, ${FAIL} failures"; exit 1
fi

section "Docker"
if command -v docker >/dev/null 2>&1; then
  ok "docker installed: $(docker --version | head -1)"
  if docker compose version >/dev/null 2>&1; then
    ok "docker compose v2 available"
  else
    bad "docker compose v2 missing. Fix: install docker-compose-plugin"
  fi
else
  bad "docker not installed. Fix: https://docs.docker.com/engine/install/"
  echo; echo "Summary: ${PASS} passed, ${WARN} warnings, ${FAIL} failures"; exit 1
fi

section "Containers"
if docker compose ps --status running 2>/dev/null | grep -q masthead || docker compose ps 2>/dev/null | tail -n +2 | grep -q .; then
  for svc in web worker scheduler postgres redis; do
    if docker compose ps 2>/dev/null | awk '{print $1}' | grep -q "^${svc}$"; then
      st=$(docker compose ps "$svc" --format '{{.Status}}' 2>/dev/null || echo "unknown")
      case "$st" in
        *healthy*|*Up*) ok "$svc running ($st)" ;;
        *) warn "$svc not healthy ($st). Fix: docker compose logs $svc" ;;
      esac
    else
      bad "$svc is not running. Fix: docker compose up -d"
    fi
  done
else
  warn "no running containers found. Fix: docker compose up -d"
fi

section "Application health"
if curl -fsS --max-time 5 http://localhost:${APP_PORT:-3000}/api/health >/dev/null 2>&1; then
  ok "GET /api/health responds"
  curl -fsS --max-time 5 http://localhost:${APP_PORT:-3000}/api/ready >/dev/null 2>&1 \
    && ok "GET /api/ready: database + queue reachable" \
    || warn "GET /api/ready failing — check postgres/redis containers"
else
  warn "web not reachable on :${APP_PORT:-3000} — if you changed APP_PORT or use a reverse proxy, verify manually"
fi

section "Migrations"
MIGCHECK=$(docker compose exec -T web npx prisma migrate status 2>/dev/null | tail -3)
if echo "$MIGCHECK" | grep -qi "up to date"; then
  ok "database migrations up to date"
elif [ -n "$MIGCHECK" ]; then
  warn "migration status unclear: $MIGCHECK"
else
  warn "could not query migration status (is the web container up?)"
fi

section "Providers (configured, not verified — use Settings → Test integration)"
grep -q "^BUFFER_ACCESS_TOKEN=..*" .env && ok "Buffer token configured" || warn "Buffer not configured — publishing disabled until you add BUFFER_ACCESS_TOKEN"
grep -q "^DISCORD_WEBHOOK_URL=..*" .env && ok "Discord webhook configured" || warn "Discord not configured — optional; notifications disabled"
grep -q "^PUBLISHING_ENABLED=false" .env && warn "KILL SWITCH IS OFF (PUBLISHING_ENABLED=false) — publishing blocked by design" || ok "publishing allowed by env (runtime toggle may still block)"

echo
echo "═══════════════════════════════════════════════════"
echo "Summary: ${PASS} passed, ${WARN} warnings, ${FAIL} failures"
[ $FAIL -gt 0 ] && exit 1
exit 0
