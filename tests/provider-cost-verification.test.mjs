import test from "node:test";
import assert from "node:assert/strict";
import {parseGenerationCost,lookupGenerationCost} from "../lib/chat/provider-cost-verification.ts";
const id="gen-abc123",model="openai/example";
const data={id,model,api_type:"completions",is_byok:false,cancelled:false,finish_reason:"stop",total_cost:0.0015,usage:0.0015};
const parse=(patch={})=>parseGenerationCost({data:{...data,...patch}},id,model);
test("generation evidence verifies exact ID and model with integer microdollar rounding",()=>{
 assert.deepEqual(parse(),{verified:true,costMicrousd:1500});
 assert.deepEqual(parse({total_cost:0,usage:0}),{verified:true,costMicrousd:0});
 assert.deepEqual(parse({total_cost:0.0000001,usage:0.0000001}),{verified:true,costMicrousd:1});
 for(const patch of [{id:"gen-other"},{model:"other/model"}])assert.deepEqual(parse(patch),{verified:false,reason:"mismatch"});
});
test("unconfirmed finality and costs cannot become settlement evidence",()=>{
 for(const patch of [{api_type:"embeddings"},{is_byok:true},{is_byok:undefined},{cancelled:true},{finish_reason:null},{finish_reason:"error"}])assert.equal(parse(patch).verified,false);
 for(const cost of [null,undefined,-1,NaN,Infinity,"0",1e7])assert.equal(parse({total_cost:cost}).verified,false);
 assert.equal(parse({usage:0}).verified,false);
 assert.equal(parseGenerationCost({},id,model).verified,false);
});
test("lookup is read-only, fixed-origin, bounded and rejects invalid identity before networking",async()=>{
 let calls=0;
 const fetcher=async(url,opts)=>{calls++;assert.equal(String(url),"https://openrouter.ai/api/v1/generation?id=gen-abc123");assert.equal(opts.method,"GET");assert.equal(opts.redirect,"error");assert.equal(opts.cache,"no-store");assert.equal(opts.headers.Authorization,"Bearer fixture-key");return Response.json({data});};
 assert.equal((await lookupGenerationCost("https://example.com",model,"fixture-key",undefined,fetcher)).verified,false);
 assert.equal(calls,0);
 assert.equal((await lookupGenerationCost(id,model,"fixture-key",undefined,fetcher)).verified,true);
 assert.equal(calls,1);
 for(const status of [401,404,429,503])assert.equal((await lookupGenerationCost(id,model,"fixture-key",undefined,async()=>new Response("",{status}))).verified,false);
 assert.equal((await lookupGenerationCost(id,model,"fixture-key",undefined,async()=>new Response("x".repeat(65537)))).verified,false);
 assert.equal((await lookupGenerationCost(id,model,"fixture-key",undefined,async()=>new Response("invalid JSON"))).verified,false);
 const controller=new AbortController();controller.abort();
 assert.equal((await lookupGenerationCost(id,model,"fixture-key",controller.signal,fetcher)).verified,false);
 assert.equal(calls,1);
});
