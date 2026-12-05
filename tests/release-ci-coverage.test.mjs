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
