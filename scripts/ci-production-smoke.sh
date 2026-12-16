#!/usr/bin/env bash
set -euo pipefail
npm run start > /tmp/nexus-smoke.log 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; cat /tmp/nexus-smoke.log' EXIT
node tests/smoke.mjs
