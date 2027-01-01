import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const paths=[".github/workflows/alpha-ci.yml",".github/workflows/credit-ci.yml",".github/workflows/nexus-benchmark-budget.yml",".github/workflows/support-ci.yml"];
test("all four release CI groups cover both integrated main and PR candidates",()=>{
 for(const path of paths){
  const text=readFileSync(new URL("../"+path,import.meta.url),"utf8");
  assert.match(text,/\n  push:\n    branches: \[[^\n]*\bmain\b[^\n]*\]/,path);
  assert.match(text,/\n  pull_request:\n    branches: \[[^\n]*\bmain\b[^\n]*\]/,path);
  assert.match(text,/\n  workflow_dispatch:\n/,path);
  assert.match(text,/permissions:\n  contents: read/,path);
 }
});

test("release CI retains actual browser, load and database checks in dedicated scripts",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const yaml=read(".github/workflows/alpha-ci.yml");
 for(const p of ["ci-production-smoke","ci-public-browser","ci-workspace-browser","ci-provider-correlation","ci-work-dispatch"]){
  assert.ok(yaml.includes("run: bash scripts/"+p+".sh"));
  assert.match(read("scripts/"+p+".sh"),/^#!\/usr\/bin\/env bash\nset -euo pipefail/);
 }
 assert.match(read("scripts/ci-public-browser.sh"),/node tests\/browser-smoke\.mjs/);
 assert.match(read("scripts/ci-public-browser.sh"),/node tests\/local-load\.mjs/);
 const workspace=read("scripts/ci-workspace-browser.sh");
 assert.match(workspace,/SMOKE_URL=http:\/\/127\.0\.0\.1:3002 node --experimental-strip-types tests\/browser-workspace\.mjs/);
 assert.match(workspace,/SMOKE_BROWSER=webkit node --experimental-strip-types tests\/browser-workspace\.mjs/);
 assert.match(workspace,/trap cleanup EXIT/);
 assert.match(read("scripts/ci-work-dispatch.sh"),/tests\/work-dispatch-checkpoint\.sql/);
 const workTests=read("tests/browser-workspace.mjs");
 assert.match(workTests,/await openFromWork\("Derin araştırma aç"\)/);
 assert.match(workTests,/await checkInlineWork\(browser,base/);
 assert.match(read("tests/browser-inline-work.mjs"),/await send\("NASA hakkında derin araştırma yap",/);
});

test("standalone and full-system PR calls cannot cancel one another",()=>{
 const groups=new Set();
 for(const path of paths){
  const yaml=readFileSync(new URL("../"+path,import.meta.url),"utf8");
  if(!yaml.includes("  workflow_call:"))continue;
  const group=yaml.match(/^  group: (.+)$/m)?.[1];
  assert.ok(group?.includes("${{ github.workflow }}"),path);
  assert.ok(group.includes("github.ref"),path);
  assert.ok(!groups.has(group),path);
  groups.add(group);
 }
 assert.equal(groups.size,3);
});
