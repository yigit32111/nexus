import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {discoverUefaClub} from "../lib/core/uefa-squad.ts";
test("malformed empty UEFA club slugs cannot cause an unbounded matching loop",()=>{
 const html='<a href="/uefachampionsleague/clubs/123----/">invalid</a><a href="/uefachampionsleague/clubs/456--juventus/">valid</a>';
 assert.equal(discoverUefaClub(html,"Juventus kadrosu","uefachampionsleague"),"456--juventus");
 assert.equal(discoverUefaClub(html,"Unlisted club","uefachampionsleague"),null);
});
test("fixture probes have one fixed loopback destination and fail closed on ambiguous occupancy",()=>{
 const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
 const helper=read("scripts/loopback-fixture-probe.mjs");
 assert.match(helper,/const hostname="127\.0\.0\.1"/);
 assert.match(helper,/const port=3001/);
 assert.match(helper,/error\.code!=="ECONNREFUSED"/);
 assert.match(helper,/path:"\/login",method:"GET",agent:false/);
 assert.doesNotMatch(helper,/process\.env|fetch\(|Authorization|Cookie/);
 for(const path of ["scripts/full-system-fixture.mjs","scripts/isolated-load-fixture.mjs"]){
  const source=read(path);
  assert.match(source,/await fixturePortOccupied\(\)/);
  assert.match(source,/await fixtureReady\(\)/);
  assert.doesNotMatch(source,/fetch\(base\+"\/login"/);
 }
});
