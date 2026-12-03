import test from "node:test";
import assert from "node:assert/strict";
import {validSpecialOrigin} from "../lib/providers/special-origin.ts";
import {generateOpenAIImage} from "../lib/providers/openai-image.ts";
const env={NEXT_PUBLIC_APP_URL:"https://old.example",RENDER_EXTERNAL_URL:"https://app.onrender.com"};
const req=(origin,site="same-origin")=>new Request("http://localhost:3000/api/image/generate",{method:"POST",headers:{origin,"sec-fetch-site":site}});
test("Render public address accepted, unrelated hosts and cross-site requests rejected",()=>{
 assert.equal(validSpecialOrigin(req("https://app.onrender.com"),env),true);
 assert.equal(validSpecialOrigin(req("https://old.example"),env),true);
 assert.equal(validSpecialOrigin(req("https://app.onrender.com","cross-site"),env),false);
 assert.equal(validSpecialOrigin(req("https://evil.example"),env),false);
 assert.equal(validSpecialOrigin(req("http://localhost:3000"),env),false);
 assert.equal(validSpecialOrigin(req("http://localhost:3000"),{}),true);
});
test("provider diagnostic codes never reveal raw errors or credentials",async()=>{
 for(const [status,code,expected] of [[429,"insufficient_quota","openai_quota"],[401,"invalid_api_key","openai_key_invalid"],[403,"permission_denied","openai_access_denied"],[404,"model_not_found","openai_model_access"],[429,"rate_limit_exceeded","openai_rate_limit"]]){
  const result=await generateOpenAIImage({prompt:"fixture",size:"1024x1024"},"fixture-key",new AbortController().signal,async()=>Response.json({error:{code,message:"private upstream error"}},{status}));
  assert.equal(result.ok,false);assert.equal(result.code,expected);
  assert.doesNotMatch(JSON.stringify(result),/private upstream error|fixture-key/);
 }
});

test("missing and null origins fail closed even when the configured app is valid",()=>{
 for(const origin of [null,"null","https://evil.example"]){
  const headers=origin===null?{}:{origin};
  assert.equal(validSpecialOrigin(new Request("https://app.onrender.com/api/image/generate",{method:"POST",headers}),env),false);
 }
});
