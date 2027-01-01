import test from "node:test";
import assert from "node:assert/strict";
import {expectedRules,mergedHead,requireChecks,verifyMerge} from "../scripts/release-evidence.mjs";
import {processHealth} from "../scripts/service-health.mjs";
import {deployedBuild} from "../scripts/check-operations.mjs";
import {reportReadiness} from "../scripts/cache-readiness.mjs";

const sha="a".repeat(40), head="b".repeat(40);
const base={ref:"main",repo:{full_name:"yigit32111/nexus"}};
const pr={base,head:{sha:head},state:"closed",merged_at:"2026-12-31T11:10:56Z",merge_commit_sha:sha};
const specs=expectedRules.find(r=>r.type==="required_status_checks").parameters.required_status_checks;
function checks(ref) {
 return {total_count:specs.length,check_runs:specs.map(c=>({
  head_sha:ref,name:c.context,app:{id:c.integration_id},status:"completed",conclusion:"success"
 }))};
}
test("release requires one merged PR on the exact NEXUS main commit",()=>{
 assert.equal(mergedHead(sha,[pr]),head);
 for(const pulls of [null,[],[pr,pr],[{...pr,merged_at:null}],[{...pr,merge_commit_sha:head}],
  [{...pr,base:{...base,ref:"dev"}}],[{...pr,base:{...base,repo:{full_name:"other/nexus"}}}],
  [{...pr,head:{sha:"invalid"}}]]){
  assert.throws(()=>mergedHead(sha,pulls),/merged PR/);
 }
});
test("each action has to match its application, SHA and final successful state",()=>{
 assert.equal(specs.length,10);
 requireChecks(sha,checks(sha));
 for(const item of checks(sha).check_runs){
  for(const change of [{app:{id:0}},{head_sha:head},{status:"queued"},{conclusion:"skipped"},{conclusion:"failure"}]){
   const data=checks(sha);
   Object.assign(data.check_runs.find(r=>r.name===item.name),change);
   assert.throws(()=>requireChecks(sha,data),/Unconfirmed/);
  }
 }
 const data=checks(sha);
 data.check_runs.push(data.check_runs[0]);
 assert.throws(()=>requireChecks(sha,data),/Incomplete/);
 data.total_count++;
 assert.throws(()=>requireChecks(sha,data),/Unconfirmed/);
});
test("a passing merge cannot replace failed PR checks or vice versa",async()=>{
 for(const fail of [null,sha,head]){
  const result=verifyMerge(sha,async path=>{
   if(path.includes("/pulls?"))return [pr];
   const ref=path.split("/")[1];
   assert.ok([head,sha].includes(ref));
   const data=checks(ref);
   if(ref===fail)data.check_runs[0].conclusion="failure";
   return data;
  });
  if(fail)await assert.rejects(result,/Unconfirmed/);
  else await result;
 }
});
test("hosted verification sends one health request and checks the exact build on an independent deadline",async()=>{
 const signals=[];
 assert.ok(await deployedBuild(sha,async(url,opts)=>{
  assert.equal(opts.redirect,"error");
  assert.equal(opts.cache,"no-store");
  signals.push(opts.signal);
  if(signals.length===1){
   assert.ok(url.endsWith("/healthz"));
   return new Response("ok");
  }
  assert.ok(url.endsWith("/manifest.webmanifest"));
  return new Response("",{headers:{"x-nexus-build-commit":sha}});
 }));
 assert.equal(signals.length,2);
 assert.notEqual(signals[0],signals[1]);
 for (const response of [new Response("loading"),new Response("ok",{status:503})])
  assert.equal((await processHealth("https://example.invalid",async()=>response)).healthy,false);
});
test("the optional startup probe reports failure without exposing error text",async()=>{
 const logs=[];
 const env={NEXUS_RENDER_CACHE_REDIS_URL:"redis://red-abcdefghijklmnopqrst:6379",
  NEXUS_RENDER_CACHE_ENCRYPTION_KEY:"b".repeat(64),NEXUS_DISTRIBUTED_CACHE_ENABLED:"true"};
 await reportReadiness(env,async()=>{throw Error("private");},s=>logs.push(s));
 assert.equal(logs.length,1);
 assert.match(logs[0],/degraded/);
 assert.doesNotMatch(logs[0],/private/);
});
test("the startup hook runs once, skips missing Redis and rejects malformed settings without printing them",async()=>{
 const {execFileSync}=await import("node:child_process");
 for(const url of ["","invalid-private-url"]){
  const output=execFileSync(process.execPath,["--experimental-strip-types","--import","./scripts/startup-probe.mjs","-e","void 0"],{
   env:{NEXUS_DISTRIBUTED_CACHE_ENABLED:"true",NEXUS_RENDER_CACHE_REDIS_URL:url},encoding:"utf8",timeout:10000
  });
  assert.equal(output.trim(),"NEXUS cache readiness "+JSON.stringify({status:url?"configuration_invalid":"skipped",checks:[]}));
 }
});
