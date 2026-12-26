import test from "node:test";
import assert from "node:assert/strict";
import {requestProviderCompletion,providerHeaderTimeout,providerCompletionTimeout} from "../lib/chat/provider-request.ts";
const opts={base:"https://openrouter.ai/api/v1",key:"fixture",referer:"https://example.test",route:{model:{id:"fixture/model",supported:["temperature"]},maxCompletionTokens:8192,maxPrice:{prompt:0,completion:0,request:0,image:0}},messages:[{role:"user",content:"test"}],temperature:0.5,stream:true,signal:new AbortController().signal};
test("request transport preserves model, output limit, pricing and usage settings",async()=>{
 let calls=0;
 const r=await requestProviderCompletion({...opts,fetcher:async(url,init)=>{calls++;assert.equal(url,opts.base+"/chat/completions");const b=JSON.parse(init.body);assert.equal(b.model,"fixture/model");assert.equal(b.max_completion_tokens,8192);assert.deepEqual(b.provider.max_price,opts.route.maxPrice);assert.equal(b.usage.include,true);assert.equal(b.temperature,.5);assert.equal(init.redirect,"error");assert.equal(b.stream,true);return new Response("ok");}});
 assert.equal(await r.text(),"ok");assert.equal(calls,1);
});
test("unsupported temperature is omitted and a rejected request is never retried",async()=>{
 let calls=0;
 const r=await requestProviderCompletion({...opts,route:{...opts.route,model:{id:"fixture/model",supported:[]}},fetcher:async(_,init)=>{calls++;assert.equal("temperature" in JSON.parse(init.body),false);return new Response(null,{status:429});}});
 assert.equal(r.status,429);assert.equal(calls,1);
});
test("invalid provider base rejected before network call",async()=>{
 await assert.rejects(requestProviderCompletion({...opts,base:"https://example.test",fetcher:async()=>{throw Error("unexpected network");}}),/CORE_PROVIDER/);
});
test("long outputs receive longer header window",()=>{assert.equal(providerHeaderTimeout(4096),20000);assert.equal(providerHeaderTimeout(16384),60000);});

test("long JSON responses have a bounded header deadline sufficient for the selected output",()=>{
 assert.equal(providerCompletionTimeout(4096),120000);
 assert.equal(providerCompletionTimeout(16384),240000);
 assert.equal(providerCompletionTimeout(32000),480000);
 assert.equal(providerHeaderTimeout(16384,false),240000);
 assert.equal(providerHeaderTimeout(32000,false),480000);
 assert.equal(providerHeaderTimeout(32000,true),120000);
});
test("only short streams with a free Auto fallback get a shorter header deadline",()=>{
 assert.equal(providerHeaderTimeout(4096,true,true),10000);
 assert.equal(providerHeaderTimeout(8192,true,true),15000);
 for(const n of [4096,8192,16384,32000]){
  assert.equal(providerHeaderTimeout(n,false,true),providerHeaderTimeout(n,false));
  if(n>8192)assert.equal(providerHeaderTimeout(n,true,true),providerHeaderTimeout(n,true));
 }
});
