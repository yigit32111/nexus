#!/usr/bin/env bash
set -euo pipefail
# Next may reconstruct localhost internally. The test client uses this explicit origin.
export NEXT_PUBLIC_APP_URL=http://127.0.0.1:3000
node --experimental-strip-types --import ./scripts/startup-probe.mjs ./node_modules/next/dist/bin/next start > /tmp/nexus-smoke.log 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; cat /tmp/nexus-smoke.log' EXIT
node tests/smoke.mjs
if [[ "${NEXT_PUBLIC_SUPABASE_URL:-}" == "https://example.supabase.co" && "${NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:-}" == "test-placeholder" ]]; then
  node tests/local-api-access.mjs
fi
