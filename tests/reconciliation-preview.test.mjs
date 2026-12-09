import test from "node:test";
import assert from "node:assert/strict";
import {previewWalletReconciliation,MAX_RECONCILIATION_PREVIEW} from "../lib/billing/reconciliation-preview.ts";
const now=Date.parse("2026-12-04T18:00:00Z");
function candidate(n=1){
 const operationId="10000000-0000-4000-8000-"+String(n).padStart(12,"0");
 const userId="20000000-0000-4000-8000-000000000001";
 const model="openai/example";
 return {operationId,userId,model,createdAt:"2026-12-01T00:00:00Z",actual:null,usage:{operationId,userId,model,provider:"OPENROUTER",feature:"chat",costMicrousd:null},link:{operationId,generationId:"gen-fixture"+n}};
}
test("preview verifies evidence without exposing operation identity or mutating inputs",async()=>{
 const rows=[candidate(),candidate(2)];
 rows[1].usage.costMicrousd=10;
 const before=JSON.stringify(rows);
 const report=await previewWalletReconciliation(rows,async(id,model)=>{assert.match(id,/^gen-fixture/);assert.equal(model,"openai/example");return {verified:true,costMicrousd:10};},{now});
 assert.deepEqual(report,{mode:"preview",examined:2,verified:2,unlinked:0,conflict:0,ineligible:0,unverified:0,deferred:0});
 assert.equal(JSON.stringify(rows),before);
 assert.equal(JSON.stringify(report).includes("gen-"),false);
});
test("unlinked, recent, settled and mismatched account records cannot trigger lookups",async()=>{
 const rows=[candidate(1),candidate(2),candidate(3),candidate(4)];
 rows[0].link=null;
 rows[1].createdAt=new Date(now-1000).toISOString();
 rows[2].actual=0;
 rows[3].usage.userId="30000000-0000-4000-8000-000000000001";
 const report=await previewWalletReconciliation(rows,async()=>{assert.fail("unexpected lookup");},{now});
 assert.equal(report.unlinked,1);assert.equal(report.ineligible,2);assert.equal(report.conflict,1);assert.equal(report.verified,0);
});
test("duplicate operation or provider IDs and conflicting known costs stay unverified",async()=>{
 const a=candidate(1),b=candidate(2),c=candidate(3),d=candidate(4);
 b.link.generationId=a.link.generationId;
 c.usage.costMicrousd=99;
 let calls=0;
 const report=await previewWalletReconciliation([a,b,c,d,d],async()=>{calls++;return {verified:true,costMicrousd:10};},{now});
 assert.equal(calls,1);assert.equal(report.conflict,5);assert.equal(report.verified,0);
});
test("batch limit, unavailable provider and cancellation remain fail-closed",async()=>{
 const noLookup=async()=>{assert.fail("unexpected lookup");};
 await assert.rejects(previewWalletReconciliation(Array.from({length:MAX_RECONCILIATION_PREVIEW+1},(_,i)=>candidate(i)),noLookup,{now}),/reconciliation_batch_limit/);
 const controller=new AbortController();
 const report=await previewWalletReconciliation([candidate(1),candidate(2),candidate(3)],async(id)=>{if(id==="gen-fixture1")throw Error("offline");controller.abort();return {verified:true,costMicrousd:0};},{now,signal:controller.signal});
 assert.equal(report.verified,0);assert.equal(report.unverified,2);assert.equal(report.deferred,1);
});
