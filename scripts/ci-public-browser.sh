#!/usr/bin/env bash
set -euo pipefail
npm run start -- --port 3001 > /tmp/nexus-browser.log 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; cat /tmp/nexus-browser.log' EXIT
for i in {1..30}; do curl -fsS http://127.0.0.1:3001/login >/dev/null && break; sleep 1; done
kill -0 "$pid"
SMOKE_URL=http://127.0.0.1:3001 node tests/browser-smoke.mjs
node tests/local-load.mjs
