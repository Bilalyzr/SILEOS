#!/usr/bin/env bash
# Campus end-to-end suite: setup -> run in real browsers -> clean up. About 3 minutes, 4 sign-ins.
# Needs the dev stack running (compose project "development") and Docker. Wait 5 minutes between runs:
# the site allows 5 sign-ins per address per 5 minutes.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
BACKEND="${CAMPUS_BACKEND_CONTAINER:-development-backend-1}"
WORK="$(mktemp -d)"
chmod 700 "$WORK"
trap 'rm -rf "$WORK"' EXIT

docker exec -i "$BACKEND" sh -c 'cd /app && python -' < "$HERE/setup.py" || exit 2
docker cp "$BACKEND:/tmp/campus_manifest.json" "$WORK/manifest.json" && chmod 600 "$WORK/manifest.json"
docker exec "$BACKEND" rm -f /tmp/campus_manifest.json

docker run --rm --network host -v "$WORK:/w/campus" -v "$HERE:/w/suite:ro" -e CAMPUS_DIR=/w/campus \
  mcr.microsoft.com/playwright/python:v1.48.0-jammy \
  sh -c 'pip install -q playwright==1.48.0 2>&1 | tail -0; python -u /w/suite/suite.py'
status=$?

[ -f "$WORK/report.json" ] && cp "$WORK/report.json" "${CAMPUS_REPORT:-/tmp/campus_report.json}"
[ -d "$WORK/shots" ] && [ -n "$(ls -A "$WORK/shots" 2>/dev/null)" ] && mkdir -p /tmp/campus_shots && cp "$WORK"/shots/* /tmp/campus_shots/
docker exec -i "$BACKEND" sh -c 'cd /app && python -' < "$HERE/../live-class/cleanup_campus_check.py"
exit $status
