import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dashboardMetrics} from "../lib/core/dashboard-metrics.ts";
const now="2026-11-30T12:00:00.000Z";
const row=(created_at,model,prompt_tokens,completion_tokens,cost_microusd)=>({created_at,model,prompt_tokens,completion_tokens,cost_microusd});
test("account dashboard filters time, exact model and query and distinguishes unknown cost",()=>{
 const rows=[row(now,"alpha",10,20,0),row("2026-11-30T11:30:00Z","beta",5,8,null),row("2026-11-30T08:00:00Z","alpha",12,30,200),row("invalid","alpha",1,1,0),row("2026-11-30T12:01:00Z","alpha",9,9,0)];
 const result=dashboardMetrics(rows,now,1);
 assert.equal(result.selected.length,2);
 assert.equal(result.cost,BigInt(0));
 assert.equal(result.unknownCost,1);
 assert.equal(result.input,BigInt(15));
 assert.equal(result.buckets.reduce((sum,b)=>sum+b.records,0),2);
 assert.equal(dashboardMetrics(rows,now,24,"alpha").selected.length,2);
 assert.equal(dashboardMetrics(rows,now,24,"","BETA").selected.length,1);
});
test("dashboard does not coerce missing and invalid metrics to known zero",()=>{
 const r=dashboardMetrics([row(now,"x",null,"bad",-1),row(now,"x","12",3,"9")],now,24);
 assert.equal(r.unknownTokens,1);assert.equal(r.unknownCost,1);
 assert.equal(r.input,BigInt(12));assert.equal(r.cost,BigInt(9));
 assert.equal(r.buckets.length,24);
});
test("dashboard loader uses authenticated identity and bounded selected fields",()=>{
 const s=readFileSync(new URL("../app/dashboard/page.tsx",import.meta.url),"utf8");
 assert.ok(s.indexOf("auth.getUser()")<s.indexOf("createAdminClient().from"));
 assert.match(s,/\.eq\("user_id",user\.id\)/);
 assert.match(s,/\.limit\(1000\)/);
 assert.match(s,/if\(error\|\|!user\)redirect/);
 assert.doesNotMatch(s,/select\("\*"\)/);
 // The only URL parameter is an allowlisted display section, never an account ID.
 assert.match(s,/const initialSection=\(await searchParams\)\.section==="credits"\?"credits":"overview";/);
 assert.equal((s.match(/\bsearchParams\b/g)||[]).length,3);
 assert.match(s,/balance\(user\.id\)/);
 assert.match(s,/initialSection=\{initialSection\}/);
});
