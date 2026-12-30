import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {deployedBuild,previewStatus,protection} from "../scripts/check-operations.mjs";
test("main rules must enforce review, strict checks and the expected integration",()=>{
 const {rules}=JSON.parse(readFileSync(".github/rulesets/main.json","utf8"));
 assert.equal(protection(rules),true);
 assert.equal(protection([]),false);
 for(const rule of rules)assert.equal(protection(rules.filter(r=>r!==rule)),false);
 rules.find(r=>r.type==="required_status_checks").parameters.required_status_checks[0].integration_id=0;
 assert.equal(protection(rules),false);
});
test("successful preview from a different Supabase project is not deployment evidence",()=>{
 const ref="a".repeat(20),url="https://"+ref+".supabase.co";
 const run={app:{slug:"supabase"},name:"Supabase Preview",details_url:"https://supabase.com/dashboard/project/"+ref,status:"completed",conclusion:"success"};
 const data={total_count:1,check_runs:[run]};
 assert.equal(previewStatus(data,url),"OK");
 assert.equal(previewStatus(data,url.replace(ref,"b".repeat(20))),"PROJECT_MISMATCH");
 assert.equal(previewStatus({...data,total_count:3},url),"UNKNOWN");
 assert.equal(previewStatus(data,undefined),"UNKNOWN");
 run.conclusion="skipped";
 assert.equal(previewStatus(data,url),"NOT_PASSED");
 run.details_url+="x";
 assert.equal(previewStatus(data,url),"PROJECT_MISMATCH");
});
test("health alone cannot confirm a deployment",async()=>{
 const sha="a".repeat(40);
 const send=async(url,opt)=>{
  assert.equal(opt.redirect,"error");
  assert.ok(opt.signal);
  return url.endsWith("healthz")?new Response("ok"):new Response(null,{headers:{"x-nexus-build-commit":sha}});
 };
 assert.equal(await deployedBuild(sha,send),true);
 assert.equal(await deployedBuild("b".repeat(40),send),false);
 assert.equal(await deployedBuild(sha,async()=>new Response("offline",{status:503})),false);
});
