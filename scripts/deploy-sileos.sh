#!/usr/bin/env bash
# SILEOS (Campus OS) deploy: the one way to ship, built to keep the 503 window as short as it can be.
#   scripts/deploy-sileos.sh frontend   build + swap the web bundle only (no API downtime)
#   scripts/deploy-sileos.sh backend    restart the API and wait until it is ready
#   scripts/deploy-sileos.sh all        both
# Only touches the compose project `development`. Never restarts the host nginx, the WAF or other sites.
set -euo pipefail
cd "$(dirname "$0")/.."
WHAT="${1:-all}"
F="-p development -f docker-compose.yml -f docker-compose.override.yml -f docker-compose.server.yml -f docker-compose.judge0.yml"
SITE="https://sileos.sashainfinity.com"

wait_ready() {  # API answers /health/ready through the container's own port
  for _ in $(seq 1 90); do
    if curl -fsS -o /dev/null --max-time 4 http://127.0.0.1:8100/health/ready; then return 0; fi
    sleep 2
  done
  echo "backend did not become ready in 180s" >&2; return 1
}

reload_edge() {  # graceful reload re-resolves container IPs; nothing is dropped (a restart would)
  docker exec development-nginx-1 nginx -t >/dev/null
  docker exec development-nginx-1 nginx -s reload
}

case "$WHAT" in frontend|backend|all) ;; *) echo "usage: $0 frontend|backend|all" >&2; exit 2;; esac

if [[ "$WHAT" == frontend || "$WHAT" == all ]]; then
  docker compose $F build frontend
  docker compose $F up -d --no-deps frontend
fi
if [[ "$WHAT" == backend || "$WHAT" == all ]]; then
  docker compose $F up -d --no-deps --force-recreate backend
  wait_ready
fi
reload_edge
sleep 2
echo "live bundle:  $(curl -fsS "$SITE/login" | grep -o 'assets/index-[^"]*\.js' | head -1)"
echo "built bundle: $(curl -fsS http://127.0.0.1:4000/ | grep -o 'assets/index-[^"]*\.js' | head -1)"
curl -fsS -o /dev/null -w "health: %{http_code}\n" "$SITE/health"
