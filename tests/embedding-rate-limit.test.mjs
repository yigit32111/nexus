import test from "node:test";
import assert from "node:assert/strict";
import {EmbeddingRateGate,readEmbeddingLimit,embeddingRouting} from "../lib/core/embedding-rate-limit.ts";
import {runLiveVectorBenchmark} from "../lib/core/live-vector-benchmark.ts";
import {EMBEDDING_MODEL} from "../lib/core/embedding-compat.ts";
import {boundedText} from "../lib/core/chat-web-research.ts";
test("429 respects Retry-After and sanitized known reason",async()=>{
 const now=1700000000000;
 const make=(metadata,headers={})=>Response.json({error:{message:"private upstream data",metadata}},{status:429,headers});
 assert.deepEqual(await readEmbeddingLimit(make({limit_source:"upstream_provider_shared_pool"},{"Retry-After":"120"}),now),{limitSource:"upstream_provider_shared_pool",retryAfter:120});
 assert.deepEqual(await readEmbeddingLimit(make({limit_source:"untrusted provider text"},{"Retry-After":new Date(now+90000).toUTCString()}),now),{limitSource:"unknown",retryAfter:90});
 assert.deepEqual(await readEmbeddingLimit(make({limit_source:"openrouter_free_tier_per_day"}),now),{limitSource:"openrouter_free_tier_per_day",retryAfter:86400});
 assert.deepEqual(await readEmbeddingLimit(make({},{"x-ratelimit-reset":String(now+125000)}),now),{limitSource:"unknown",retryAfter:125});
 assert.deepEqual(await readEmbeddingLimit(new Response("not json",{status:429}),now),{limitSource:"unknown",retryAfter:60});
});
test("cooldown cannot be shortened by a concurrent failure",()=>{
 const gate=new EmbeddingRateGate();
 gate.block({limitSource:"unknown",retryAfter:120},1000);
 gate.block({limitSource:"upstream_provider_shared_pool",retryAfter:1},2000);
 assert.deepEqual(gate.current(2000),{limitSource:"unknown",retryAfter:119});
 assert.equal(gate.current(121000),null);
});
test("a 429 immediately stops benchmark and subsequent calls consume no provider quota",async()=>{
 const gate=new EmbeddingRateGate();let calls=0,reserves=0;
 const fetcher=async(url,init)=>{
  calls++;
  if(url.endsWith("/models"))return Response.json({data:[{id:EMBEDDING_MODEL,pricing:{prompt:"0",completion:"0"}}]});
  const body=JSON.parse(init.body);assert.equal(body.model,EMBEDDING_MODEL);assert.deepEqual(body.provider,embeddingRouting);
  assert.ok(Object.values(body.provider.max_price).every(x=>x===0));
  return Response.json({error:{metadata:{limit_source:"openrouter_free_tier_per_day"},message:"private provider response"}},{status:429,headers:{"Retry-After":"3600"}});
 };
 const args={key:"fixture",signal:new AbortController().signal,rateGate:gate,fetcher,reserve:async()=>{reserves++;return true;}};
 const first=await runLiveVectorBenchmark(args);
 assert.deepEqual(first,{ok:false,reason:"rate_limit",phase:"query",attempts:1,httpStatus:429,limitSource:"openrouter_free_tier_per_day",retryAfter:3600});
 const second=await runLiveVectorBenchmark(args);
 assert.equal(second.reason,"rate_limit");assert.equal(second.attempts,0);assert.equal(second.phase,"catalog");assert.ok(second.retryAfter>0&&second.retryAfter<=3600);
 assert.equal(calls,2);assert.equal(reserves,1);
 assert.ok(!JSON.stringify(first).includes("private provider response"));
});

test("error-body reading is opt-in and stays bounded",async()=>{
 assert.equal(await boundedText(new Response("private",{status:429}),100),"");
 assert.equal(await boundedText(new Response("limited",{status:429}),100,true),"limited");
 const oversize=Response.json({error:{metadata:{limit_source:"openrouter_free_tier_per_day"},message:"x".repeat(17000)}},{status:429});
 assert.deepEqual(await readEmbeddingLimit(oversize),{limitSource:"unknown",retryAfter:60});
});
