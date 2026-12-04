import test from "node:test";
import assert from "node:assert/strict";
import {createReconciliationPreviewHandler} from "../lib/billing/reconciliation-preview-http.ts";
const url="https://nexus.example/api/admin/reconciliation-preview";
const owner="10000000-0000-4000-8000-000000000001";
const env={NEXT_PUBLIC_APP_URL:"https://nexus.example",NEXUS_RECONCILIATION_PREVIEW_ENABLED:"true",NEXUS_PROVIDER_GENERATION_LOG_ENABLED:"true"};
const report={mode:"preview",examined:0,verified:0,unlinked:0,conflict:0,ineligible:0,unverified:0,deferred:0};
function setup(patch={}){
 let calls=0;
 const POST=createReconciliationPreviewHandler({env,verifiedUser:async()=>({id:owner}),isOwner:id=>id===owner,preview:async()=>{calls++;return report;},...patch});
 return {POST,calls:()=>calls};
}
const req=(options={},target=url)=>new Request(target,{method:"POST",headers:{Origin:"https://nexus.example"},...options});
test("anonymous and non-owner accounts are denied before any lookup",async()=>{
 for(const user of [null,{id:"other"},{id:owner,is_anonymous:true}]){
  const s=setup({verifiedUser:async()=>user});
  assert.equal((await s.POST(req())).status,401);
  assert.equal(s.calls(),0);
 }
});
test("both flags must explicitly enable preview; wrong or absent origin denied",async()=>{
 for(const e of [{...env,NEXUS_RECONCILIATION_PREVIEW_ENABLED:undefined},{...env,NEXUS_PROVIDER_GENERATION_LOG_ENABLED:"false"}]){
  const s=setup({env:e});assert.equal((await s.POST(req())).status,503);assert.equal(s.calls(),0);
 }
 const s=setup();
 for(const headers of [{},{Origin:"https://other.example"},{Origin:"https://nexus.example","Sec-Fetch-Site":"cross-site"}])assert.equal((await s.POST(req({headers}))).status,403);
 assert.equal(s.calls(),0);
});
test("no client-supplied selectors, one bounded preview per minute and private report",async()=>{
 const s=setup();
 assert.equal((await s.POST(req({body:"{}"}))).status,400);
 assert.equal((await s.POST(req({},url+"?id=gen-other"))).status,400);
 const r=await s.POST(req());assert.equal(r.status,200);
 assert.deepEqual(await r.json(),report);
 assert.match(r.headers.get("cache-control"),/no-store/);
 assert.equal(r.headers.get("cross-origin-resource-policy"),"same-origin");
 assert.equal((await s.POST(req())).status,429);
 assert.equal(s.calls(),1);
});
test("provider failures produce generic errors without disclosing details",async()=>{
 const s=setup({preview:async()=>{throw Error("private fixture");}});
 const r=await s.POST(req());assert.equal(r.status,503);
 assert.deepEqual(await r.json(),{error:"preview_unavailable"});
});
