import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {checkOpenAIReadiness,OPENAI_MODELS_URL} from "../lib/providers/openai-readiness.ts";
test("missing key never makes a provider request",async()=>{
 const value=await checkOpenAIReadiness("",async()=>{throw Error("must not fetch");});
 assert.deepEqual(value,{configured:false,status:"not_configured",inferenceEnabled:false});
});
test("OpenAI connection check is GET-only, bounded, and does not disclose model IDs or key",async()=>{
 const value=await checkOpenAIReadiness("fixture-key",async(url,options)=>{
  assert.equal(url,OPENAI_MODELS_URL);
  assert.equal(options.method,"GET");
  assert.equal(options.headers.Authorization,"Bearer fixture-key");
  assert.equal(options.redirect,"error");
  assert.ok(options.signal);
  return Response.json({data:[{id:"fixture-a"},{id:"fixture-a"},{id:"fixture-b"}]});
 });
 assert.deepEqual(value,{configured:true,status:"connected",modelCount:2,inferenceEnabled:false});
});
test("provider errors expose only sanitized connection states",async()=>{
 for(const [code,status] of [[401,"unauthorized"],[403,"unauthorized"],[429,"rate_limited"],[500,"unavailable"]]){
  const value=await checkOpenAIReadiness("fixture-key",async()=>new Response("private provider data",{status:code}));
  assert.deepEqual(value,{configured:true,status,inferenceEnabled:false});
 }
 assert.equal((await checkOpenAIReadiness("fixture-key",async()=>Response.json({data:null}))).status,"unavailable");
 assert.equal((await checkOpenAIReadiness("fixture-key",async()=>{throw Error("private message");})).status,"unavailable");
});
test("admin route retains owner authorization and never exposes key in client code",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const route=read("app/api/admin/openai-readiness/route.ts");
 assert.ok(route.indexOf("!isCoreOwnerId(user.id)")<route.indexOf("checkOpenAIReadiness(process.env.OPENAI_API_KEY)"));
 assert.ok(route.includes('export async function POST'));
 assert.ok(route.includes('new FixedWindowRateGate(3,60000,100)'));
 assert.ok(read("app/admin/page.tsx").includes("isCoreOwnerId(admin.id)&&<><OpenAIReadiness/>"));
 assert.doesNotMatch(read("components/OpenAIReadiness.tsx"),/process\.env|api\.openai\.com|Bearer/);
});
