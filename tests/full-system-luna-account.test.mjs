import test from "node:test";
import assert from "node:assert/strict";
import {lunaAccountPreflight} from "../scripts/full-system-luna-account.mjs";
import {lunaModel} from "../scripts/full-system-luna-preflight.mjs";
const key="sk-or-v1-"+"a".repeat(64);
const metadata={data:{is_management_key:false,is_provisioning_key:false,limit_remaining:0,label:"PRIVATE LABEL"}};
const row={id:lunaModel,context_length:128000,architecture:{input_modalities:["text"],output_modalities:["text"]},pricing:{prompt:"0.0000002",completion:"0.0000012"},top_provider:{max_completion_tokens:4096}};
test("Luna account checks exactly two authenticated GET endpoints, never inference",async()=>{
 const calls=[];
 const result=await lunaAccountPreflight(key,async(url,options)=>{
  calls.push(url);
  assert.equal(options.method,"GET");
  assert.equal(options.headers.Authorization,"Bearer "+key);
  assert.equal(options.redirect,"error");
  assert.equal(options.body,undefined);
  return Response.json(url.endsWith("/key")?metadata:{data:[row]});
 });
 assert.deepEqual(calls,["https://openrouter.ai/api/v1/key","https://openrouter.ai/api/v1/models/user"]);
 assert.equal(result.passed,true);
 assert.equal(result.keyAuthenticated,true);
 assert.equal(result.modelListed,true);
 assert.equal(result.keyRemainingAllowsSample,false);
 assert.equal(result.zeroRemaining,true);
 assert.equal(result.inferenceRequests,0);
 assert.equal(result.realModelResponseVerified,false);
 assert.equal(result.realInferenceLatencyVerified,false);
 assert.ok(!JSON.stringify(result).includes(key));
 assert.ok(!JSON.stringify(result).includes("PRIVATE LABEL"));
});
test("Luna account fails closed for missing key, unauthorized access, disallowed model and management keys",async()=>{
 let calls=0;
 const bad=await lunaAccountPreflight("",async()=>{calls++;throw Error("must not call")});
 assert.equal(bad.passed,false);
 assert.equal(calls,0);
 assert.equal((await lunaAccountPreflight(key,async()=>new Response("secret body",{status:401}))).reason,"key_metadata_unavailable");
 const management=await lunaAccountPreflight(key,async()=>Response.json({data:{...metadata.data,is_management_key:true}}));
 assert.equal(management.reason,"key_type_unverified");
 const missing=await lunaAccountPreflight(key,async url=>Response.json(url.endsWith("/key")?metadata:{data:[]}));
 assert.equal(missing.reason,"model_not_listed");
 assert.equal(missing.modelListed,false);
 assert.equal(missing.inferenceRequests,0);
});
test("unlimited or unknown key budget is not evidence that inference is authorized",async()=>{
 const result=await lunaAccountPreflight(key,async url=>Response.json(url.endsWith("/key")?{data:{...metadata.data,limit_remaining:null}}:{data:[row]}));
 assert.equal(result.keyBudgetKnown,false);
 assert.equal(result.keyRemainingAllowsSample,null);
 assert.equal(result.realModelResponseVerified,false);
});
