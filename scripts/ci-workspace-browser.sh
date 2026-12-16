#!/usr/bin/env bash
set -euo pipefail
backup="$(mktemp -d)"
cp app/page.tsx "$backup/page.tsx"
mv .next "$backup/production-next"
pid=""
cleanup() {
  if [ -n "$pid" ]; then kill "$pid" 2>/dev/null || true; fi
  cp "$backup/page.tsx" app/page.tsx
  rm -rf .next
  mv "$backup/production-next" .next
  rm -rf "$backup"
  if [ -f /tmp/nexus-workspace-fixture.log ]; then cat /tmp/nexus-workspace-fixture.log; fi
}
trap cleanup EXIT
node --input-type=module <<'JS'
import {readFileSync,writeFileSync} from "node:fs";
const file="app/page.tsx";
const source=readFileSync(file,"utf8");
const importLine='import { connection } from "next/server";';
const requestBoundary='  await connection();';
if(source.split(importLine).length!==2||source.split(requestBoundary).length!==2)throw Error("Fixture root contract changed");
writeFileSync(file,source.replace(importLine,"").replace(requestBoundary,""));
JS
npm run build
cp "$backup/page.tsx" app/page.tsx
test -s .next/server/app/index.html
test -s .next/server/app/workspace.html
npm run start -- --port 3002 > /tmp/nexus-workspace-fixture.log 2>&1 &
pid=$!
for i in {1..30}; do curl -fsS http://127.0.0.1:3002/login >/dev/null && break; sleep 1; done
kill -0 "$pid"
SMOKE_URL=http://127.0.0.1:3002 node --experimental-strip-types tests/browser-workspace.mjs
SMOKE_URL=http://127.0.0.1:3002 SMOKE_BROWSER=webkit node --experimental-strip-types tests/browser-workspace.mjs
