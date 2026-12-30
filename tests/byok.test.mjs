import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes,randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {createAdapter,estimateCost,getModelCapabilities,normalizeResponse,normalizeUsage,normalizeError} from "../lib/ai/providers/adapter.ts";
import {registry} from "../lib/ai/providers/registry.ts";
import {providers,identity,personalTarget,messages,failure} from "../lib/ai/types.ts";
import {configured,seal,open} from "../lib/ai/byok/vault.ts";
import {priceCoverage,parseBudget,defaults,ceiling,quote,credential} from "../lib/ai/byok/policy.ts";
import {filterModelCatalog} from "../lib/core/model-picker.ts";
import {workAllowed} from "../lib/core/work-access.ts";
const key=randomBytes(24).toString("hex");
const binding={user_id:randomUUID(),provider:"openai",id:randomUUID()};
const env={NEXUS_BYOK_KEY_VERSION:"v1",NEXUS_BYOK_KEYRING:JSON.stringify({v1:randomBytes(32).toString("hex"),v2:randomBytes(32).toString("hex")}),NEXUS_BYOK_ENABLED:"true"};
const signal=()=>new AbortController().signal;
test("BYOK disabled by default or missing current version",()=>{
 assert.equal(configured({}),false);
 assert.equal(configured(env),true);
 for(const patch of [{NEXUS_BYOK_KEYRING:"{}"},{NEXUS_BYOK_ENABLED:"false"},{NEXUS_BYOK_KEY_VERSION:"v3"}])assert.equal(configured({...env,...patch}),false);
 assert.throws(()=>seal(binding,key,{}));
 assert.throws(()=>credential("bad\nvalue"));
});
test("credential round trip, version rotation, nonce separation and binding",()=>{
 const first=seal(binding,key,env),second=seal(binding,key,env);
 assert.notEqual(first.nonce,second.nonce);
 assert.ok(!JSON.stringify(first).includes(key));
 const next={...env,NEXUS_BYOK_KEY_VERSION:"v2"};
 assert.equal(open(binding,first,next),key);
 assert.equal(seal(binding,key,next).version,"v2");
 for(const patch of [{user_id:randomUUID()},{provider:"gemini"},{id:randomUUID()}])assert.throws(()=>open({...binding,...patch},first,env));
 assert.throws(()=>open(binding,{...first,tag:second.tag},env));
});
test("personal identity distinguishes account connections and catalog funding",()=>{
 const id=identity(binding,"org/model:free");
 assert.deepEqual(personalTarget(id),{model:"org/model:free",provider:"openai",id:binding.id});
 assert.equal(personalTarget("byok/custom/"+binding.id+"/m"),undefined);
 const models=[{id,personal:true,name:"same"},{id:"org/model:free",free:true,name:"same"},{id:"org/model",free:false,name:"same"}];
 for(const [index,filter] of ["personal","free","pro"].entries())assert.deepEqual(filterModelCatalog(models,[],filter,"same"),[models[index]]);
 assert.equal(workAllowed(binding.user_id,{accountId:binding.user_id,plan:"free",personal:true}),false);
});
for(const provider of providers)test("protected metadata and normalized chat for "+provider,async()=>{
 const id=provider==="gemini"?"gemini-test":"gpt-fixture";
 const calls=[];
 const adapter=createAdapter(provider,key,signal(),async(url,options)=>{
  assert.equal(options.redirect,"error");
  assert.equal(new URL(url).origin,new URL(registry[provider].base).origin);
  assert.ok(!url.includes(key)&&!options.body?.includes(key));
  calls.push(url);
  if(!Object.values(options.headers).some(v=>v.includes(key)))return new Response(null,{status:401});
  if(url.endsWith("/key"))return Response.json({data:{label:"test",usage:provider==="llmgateway"?"0":0}});
  if(!options.body)return Response.json({data:[{id,type:"chat",supportedGenerationMethods:["generateContent"],context_length:8192}]});
  const req=JSON.parse(options.body);
  assert.equal(req.model,id);
  if(!req.stream)return Response.json({choices:[{message:{content:"OK"}}],usage:{prompt_tokens:4,completion_tokens:2}});
  return new Response(provider==="anthropic"?'data: {"delta":{"text":"OK"}}\n\ndata: {"type":"message_stop"}\n\n':'data: {"choices":[{"delta":{"content":"OK"}}]}\n\ndata: [DONE]\n\n');
 });
 const catalog=await adapter.validateConnection();
 assert.equal(catalog[0].context,8192);
 assert.equal((await adapter.createCompletion(id,[])).usage.input,4);
 const chunks=await Array.fromAsync(adapter.createStreamingCompletion(id,[]));
 assert.equal(chunks[0].text,"OK");
 assert.equal(calls.length,4);
});
test("public catalog alone cannot validate a supplied key",async()=>{
 const adapter=createAdapter("groq",key,signal(),async()=>Response.json({data:[{id:"test"}]}));
 await assert.rejects(adapter.validateConnection(),{code:"UNVERIFIED"});
});
test("rejected keys and provider errors never reflect raw response or key",async()=>{
 const adapter=createAdapter("openai",key,signal(),async()=>Response.json({error:{message:key}},{status:401}));
 await assert.rejects(adapter.validateConnection(),error=>error.code==="INVALID_API_KEY"&&!String(error).includes(key));
 for(const [status,expected] of [[402,"INSUFFICIENT_BALANCE"],[403,"MODEL_ACCESS_DENIED"],[404,"MODEL_NOT_FOUND"],[429,"RATE_LIMIT_EXCEEDED"],[504,"CONNECTION_TIMEOUT"],[503,"PROVIDER_UNAVAILABLE"]]){
  assert.equal(normalizeError(status).code,expected);
 }
 assert.equal(normalizeError(401,"key_revoked").code,"REVOKED_API_KEY");
 assert.equal(failure(new DOMException(key,"TimeoutError")),"CONNECTION_TIMEOUT");
 for(const pair of Object.values(messages))assert.equal(pair.length,2);
});
test("cancel before dispatch and incomplete SSE never silently retry",async()=>{
 let calls=0;
 const adapter=createAdapter("groq",key,signal(),async()=>{calls++;return new Response('data: {"choices":[{"delta":{"content":"partial"}}]}\n');});
 const stream=adapter.createStreamingCompletion("fixture",[]);
 assert.equal((await stream.next()).value.text,"partial");
 await assert.rejects(stream.next(),{code:"STREAM_INTERRUPTED"});
 adapter.cancelRequest();await assert.rejects(adapter.listModels());
 assert.equal(calls,1);
});
test("unknown costs, token normalization and reviewed ceiling expiry",()=>{
 assert.equal(normalizeUsage({input_tokens:3,cache_read_input_tokens:2}).input,5);
 assert.equal(normalizeUsage({prompt_tokens_details:{cached_tokens:7}}).cached,7);
 assert.equal(normalizeUsage({}).reported,undefined);
 assert.equal(normalizeResponse({choices:[{finish_reason:"length"}]}).limited,true);
 assert.equal(getModelCapabilities("openai",{id:"text-embedding-3"}),undefined);
 assert.equal(estimateCost(undefined,10,5),null);
 const price={input:2,output:5};
 assert.equal(estimateCost(price,10,5),45);
 assert.ok(quote(price,[{role:"user",content:"text"}])>5120);
 assert.equal(ceiling("groq","m",JSON.stringify({"groq/m":{...price,expires:"2001-01-01"}})),undefined);
 assert.deepEqual(parseBudget(defaults),defaults);
 assert.throws(()=>parseBudget({...defaults,daily:-1}));
 assert.throws(()=>parseBudget({...defaults,threshold:5}));
});
test("personal path stays ahead of platform spend and cache",()=>{
 const source=readFileSync("lib/chat/server/validation.ts","utf8");
 assert.ok(source.indexOf("if(needsWork")<source.indexOf("return personalChat("));
 assert.ok(source.indexOf("return personalChat(")<source.indexOf('await timed("memoryRead"'));
 const service=readFileSync("lib/ai/byok/chat.ts","utf8");
 assert.doesNotMatch(service,/createCompletionLedger|reserveRequest|privateResponseCache|distributedResponseCache|routeModel|nexus_billing/);
 assert.match(service,/nexus_byok_reserve/);
});
test("published text rates expire and operator policy cannot fall back",()=>{
 const now=Date.parse("2026-12-30"),id="openai/gpt-oss-20b";
 assert.deepEqual(ceiling("groq",id,undefined,now),{input:0.17,output:0.36});
 assert.deepEqual(ceiling("deepseek","deepseek-flash",undefined,now),{input:0.3,output:1.2});
 for(const override of ["{}","invalid",'{"groq/openai/gpt-oss-20b":{"input":1,"output":2,"expires":"2026-01-01"}}'])
  assert.equal(ceiling("groq",id,override,now),undefined);
 assert.equal(ceiling("groq",id,undefined,Date.parse("2027-01-28")),undefined);
 assert.equal(ceiling("openrouter",id,undefined,now),undefined);
});
test("gateway rejects an unverified 200 before listing the public catalog",async()=>{
 for(const body of ["<html>login</html>","{}",'{"data":[]}', '{"data":{"label":"test"}}','{"data":{"label":"test","usage":"0"},"error":true}']){
  const calls=[];
  const probe=createAdapter("llmgateway",key,signal(),async url=>{calls.push(url);return new Response(body);});
  await assert.rejects(probe.validateConnection(),{code:"UNVERIFIED"});
  assert.deepEqual(calls,["https://api.llmgateway.io/v1/key"]);
 }
});
test("stream metadata and final usage across providers are retained",async()=>{
 const frames=[
  {type:"message_start",message:{usage:{input_tokens:13,cache_read_input_tokens:5,cache_creation_input_tokens:4}}},
  {delta:{text:"Hello"}},
  {type:"message_stop",usage:{output_tokens:9}},
 ];
 const adapter=createAdapter("anthropic",key,signal(),async()=>new Response(frames.map(f=>"data: "+JSON.stringify(f)+"\n\n").join("")));
 const results=await Array.fromAsync(adapter.createStreamingCompletion("fixture",[]));
 assert.equal(results[0].usage.input,22);
 assert.equal(results[0].usage.cached,5);
 assert.equal(results.at(-1).usage.output,9);
 assert.equal(normalizeResponse({x_groq:{usage:{completion_tokens:27}}}).usage.output,27);
 const deepseek=normalizeUsage({prompt_tokens:35,prompt_cache_hit_tokens:20});
 assert.equal(deepseek.cached,20);
 assert.equal(deepseek.input,35);
});
test("stream errors are mapped without disclosing upstream text",()=>{
 for(const [type,code] of [["authentication_error","INVALID_API_KEY"],["permission_error","MODEL_ACCESS_DENIED"],["rate_limit_error","RATE_LIMIT_EXCEEDED"],["overloaded_error","PROVIDER_UNAVAILABLE"]])
  assert.throws(()=>normalizeResponse({type:"error",error:{type,message:key}}),e=>e.code===code&&!String(e).includes(key));
 assert.throws(()=>normalizeResponse({error:{code:429}}),{code:"RATE_LIMIT_EXCEEDED"});
});
test("unsupported output families are never advertised as text chat",()=>{
 for(const id of ["gpt-image-1","gpt-4o-search-preview","o3-deep-research","gpt-5-pro","gpt-5-codex"])
  assert.equal(getModelCapabilities("openai",{id}),undefined);
 assert.equal(getModelCapabilities("gemini",{id:"gemini-live-test",supportedGenerationMethods:["generateContent"]}),undefined);
 assert.equal(getModelCapabilities("openrouter",{id:"fixture",architecture:{output_modalities:["image"]}}),undefined);
 assert.equal(getModelCapabilities("groq",{id:"retired",active:false}),undefined);
});
test("personal budgets use exact published text identifiers only",()=>{
 const now=Date.parse("2026-12-30");
 for(const [p,id,input,output] of [
  ["openai","gpt-5.4-mini",0.75,4.5],["anthropic","claude-sonnet-4-6",3,15],
  ["gemini","gemini-3.8-flash",1.5,7.5],["mistral","mistral-small-2603",0.15,0.6],
 ]) {
  assert.deepEqual(ceiling(p,id,undefined,now),{input,output});
  assert.equal(ceiling(p,id+"-custom",undefined,now),undefined);
  assert.equal(ceiling("openrouter",id,undefined,now),undefined);
 }
});
test("price coverage ignores invalid calendar dates, disabled providers and expired entries",()=>{
 const now=Date.parse("2026-12-30");
 const row=expires=>({input:1,output:2,expires});
 const config=JSON.stringify({"groq/a":row("2027-02-29"),"groq/b":row("2026-12-30T24:00:00Z"),
  "groq/c":row("2026-12-30"),"openai/a":row("2027-02-01"),"gemini/b":row("2027-01-01")});
 assert.deepEqual(priceCoverage(["groq","openai"],config,now),{count:1,missing:["groq"],firstExpiry:"2027-02-01T00:00:00.000Z"});
 for(const malformed of ["{}","null","false","[]","bad"])
  assert.deepEqual(priceCoverage(["groq"],malformed,now),{count:0,missing:["groq"],firstExpiry:null});
});
