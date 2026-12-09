import test from "node:test";
import assert from "node:assert/strict";
import {lunaModel,lunaPreflight,fetchLunaPreflight} from "../scripts/full-system-luna-preflight.mjs";
const row={id:lunaModel,name:"Luna fixture",context_length:128000,architecture:{input_modalities:["text"],output_modalities:["text"]},pricing:{prompt:"0.0000002",completion:"0.0000012"},top_provider:{max_completion_tokens:4096}};
test("Luna preflight estimates only a synthetic budget and preserves paid isolation",()=>{
 const r=lunaPreflight({data:[row]});
 assert.equal(r.passed,true);
 assert.equal(r.inferenceRequests,0);
 assert.equal(r.actualInferenceCostMicrousd,0);
 assert.equal(r.realModelResponseVerified,false);
 assert.equal(r.autoExcludesPaid,true);
 assert.equal(r.manualModelEligible,true);
 // USD/million is a display conversion, not an integer ledger amount.
 assert.ok(Math.abs(r.promptUsdPerMillion-.2)<1e-12);
 assert.ok(Math.abs(r.completionUsdPerMillion-1.2)<1e-12);
 assert.equal(r.estimatedReservationMicrousd,7680);
});
test("Luna preflight rejects unlisted, duplicate, unverified and unsupported models",()=>{
 for(const data of [[],[row,row],[{...row,id:lunaModel+":free"}],[{...row,pricing:{prompt:"0",completion:"0"}}],[{...row,pricing:{...row.pricing,request:"0.01"}}],[{...row,top_provider:{max_completion_tokens:1}}]]){
  const r=lunaPreflight({data});
  assert.equal(r.passed,false);
  assert.equal(r.inferenceRequests,0);
  assert.equal(r.realModelResponseVerified,false);
 }
});
test("Luna preflight fetches exactly one public catalog GET without credentials or prompts",async()=>{
 let calls=0;
 const report=await fetchLunaPreflight(async(url,options)=>{
  calls++;
  assert.equal(url,"https://openrouter.ai/api/v1/models");
  assert.equal(options.method,"GET");
  assert.deepEqual(options.headers,{Accept:"application/json"});
  assert.equal(options.body,undefined);
  assert.equal(options.redirect,"error");
  return Response.json({data:[row]});
 });
 assert.equal(calls,1);
 assert.equal(report.passed,true);
 const bad=await fetchLunaPreflight(async()=>new Response("private detail",{status:429}));
 assert.equal(bad.reason,"catalog_unavailable");
 assert.doesNotMatch(JSON.stringify(bad),/private detail/);
});
