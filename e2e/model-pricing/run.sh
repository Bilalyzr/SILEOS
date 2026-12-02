#!/usr/bin/env bash
# 3D model pricing end-to-end suite: setup -> run in real browsers -> clean up. About 3 minutes, 2 sign-ins.
# Needs the dev stack running (compose project "development") and Docker. The site allows 5 sign-ins per address
# per 5 minutes, so leave a gap between runs.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
BACKEND="${PRICING_BACKEND_CONTAINER:-development-backend-1}"
WORK="$(mktemp -d)"
chmod 700 "$WORK"
trap 'rm -rf "$WORK"' EXIT

docker exec -i "$BACKEND" sh -c 'cd /app && python -' < "$HERE/setup.py" || exit 2
docker cp "$BACKEND:/tmp/pricing_manifest.json" "$WORK/manifest.json" && chmod 600 "$WORK/manifest.json"
docker exec "$BACKEND" rm -f /tmp/pricing_manifest.json

docker run --rm --network host -v "$WORK:/w/pricing" -v "$HERE:/w/suite:ro" -e PRICING_DIR=/w/pricing \
  mcr.microsoft.com/playwright/python:v1.48.0-jammy \
  sh -c 'pip install -q playwright==1.48.0 2>&1 | tail -0; python -u /w/suite/suite.py'
status=$?

[ -f "$WORK/report.json" ] && cp "$WORK/report.json" "${PRICING_REPORT:-/tmp/pricing_report.json}"
[ -d "$WORK/shots" ] && [ -n "$(ls -A "$WORK/shots" 2>/dev/null)" ] && mkdir -p /tmp/pricing_shots && cp "$WORK"/shots/* /tmp/pricing_shots/
docker exec -i "$BACKEND" sh -c 'cd /app && python -' < "$HERE/cleanup.py"
exit $status
