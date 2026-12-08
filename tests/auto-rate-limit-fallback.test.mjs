import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {inspectProviderRateLimit,canRetryAutoRejection} from "../lib/chat/provider-rejection.ts";
import {reservationMode} from "../lib/chat/reservation-policy.ts";
const auto={paid:false,automatic:true,comparison:false,aborted:false};
const response=source=>new Response(JSON.stringify({error:{metadata:{limit_source:source}}}),{status:429,headers:{"Retry-After":"1"}});
test("only explicitly model-scoped 429 permits a bounded automatic retry",async()=>{
 for(const [source,expected] of [["upstream_provider_model_limit",true],["upstream_provider_shared_pool",true],["openrouter_free_tier_daily",false],["openrouter_key_limit",false],["unknown",false],[undefined,false]]){
  const limit=await inspectProviderRateLimit(response(source));
  assert.equal(canRetryAutoRejection(429,limit,auto),expected,source);
 }
});
test("never retry paid, explicitly selected, comparison or cancelled requests",()=>{
 const limit={scope:"model",wait:"1"};
 for(const extra of [{paid:true},{automatic:false},{comparison:true},{aborted:true}])assert.equal(canRetryAutoRejection(429,limit,{...auto,...extra}),false);
 assert.equal(canRetryAutoRejection(503,undefined,auto),true);
 for(const code of [400,401,402,403,404,429])assert.equal(canRetryAutoRejection(code,undefined,auto),false);
});
test("abort of a stalled 429 body is classified unknown without waiting for upstream cancellation", {timeout:1000},async()=>{
 const c=new AbortController();
 const res=new Response(new ReadableStream({cancel(){return new Promise(()=>{});}}),{status:429});
 const pending=inspectProviderRateLimit(res,c.signal);
 c.abort();assert.deepEqual(await pending,{wait:undefined,scope:"unknown"});
});
test("route preserves one retry, zero pricing and fresh quota even for a pre-reserved search",()=>{
 const route=readFileSync(new URL("../app/api/chat/route.ts",import.meta.url),"utf8");
 assert.match(route,/canRetryAutoRejection\(response.status,rateLimit/);
 assert.match(route,/exclude:first.model.id/);
 assert.match(route,/alternative.reserve===0&&Object.values\(alternative.maxPrice\).every\(v=>v===0\)/);
 assert.equal((route.match(/complete\(alternative,true\)/g)||[]).length,1);
 assert.match(route,/freeOnly: !paidChoice/);
 assert.equal(reservationMode({ownerChat:false,giftChoice:false,paidChoice:false,complimentary:false,freeSearchReserved:true,retry:true}),"free");
});
