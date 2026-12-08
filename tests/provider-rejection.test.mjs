import test from "node:test";
import assert from "node:assert/strict";
import {providerRejection} from "../lib/chat/provider-rejection.ts";
const fixture=(paid=false)=>{const notes=[];return {notes,options:{paid,model:"fixture/free",noteRateLimit:(...args)=>notes.push(args)}}};
test("free account-wide provider quota uses bounded retry guidance and records cooldown",async()=>{
 const {notes,options}=fixture();
 const res=new Response(JSON.stringify({error:{message:"private upstream data",metadata:{limit_source:"openrouter_free_tier_daily"}}}),{status:429,headers:{"Retry-After":"30"}});
 const result=await providerRejection(res,options);
 assert.equal(result.status,429);assert.equal(result.headers["Retry-After"],"30");
 assert.match(result.body.error,/ortak kullanım kotasına/);assert.match(result.body.error,/Auto ücretli modele geçmez/);
 assert.doesNotMatch(result.body.error,/private upstream/);assert.deepEqual(notes,[["fixture/free","30","account"]]);
});
test("paid rate limit does not change free routing cooldown",async()=>{
 const {notes,options}=fixture(true);
 const result=await providerRejection(new Response(JSON.stringify({error:{metadata:{limit_source:"upstream_provider_model_limit"}}}),{status:429,headers:{"Retry-After":"999999"}}),options);
 assert.equal(result.status,429);assert.equal(result.headers["Retry-After"],undefined);
 assert.match(result.body.error,/geçici olarak yoğun/);assert.doesNotMatch(result.body.error,/Auto ücretli/);assert.deepEqual(notes,[]);
});
test("invalid or oversized error body does not leak upstream details",async()=>{
 for(const body of ["not-json","x".repeat(40000)]){
  const {notes,options}=fixture();
  const result=await providerRejection(new Response(body,{status:429}),options);
  assert.equal(result.status,429);assert.match(result.body.error,/doğrulanamadı/);assert.deepEqual(notes,[["fixture/free",undefined,"unknown"]]);
 }
 const {options}=fixture();
 for(const status of [401,402,503]){
  const response=new Response("upstream-private",{status});
  const result=await providerRejection(response,options);
  assert.equal(result.status,502);assert.equal(result.headers["Cache-Control"],"no-store");
  assert.doesNotMatch(result.body.error,/upstream-private/);assert.equal(response.bodyUsed,true);
 }
});

test("already classified 429 is not read or cooled down twice",async()=>{
 const {notes,options}=fixture();
 const res=new Response(JSON.stringify({error:{metadata:{limit_source:"upstream_provider_model_limit"}}}),{status:429,headers:{"Retry-After":"1"}});
 const {inspectProviderRateLimit}=await import("../lib/chat/provider-rejection.ts");
 const limit=await inspectProviderRateLimit(res);
 assert.deepEqual(limit,{wait:"1",scope:"model"});
 assert.equal(res.bodyUsed,true);
 const result=await providerRejection(res,{...options,rateLimit:limit,alreadyNoted:true});
 assert.match(result.body.error,/geçici olarak yoğun/);assert.equal(result.status,429);assert.deepEqual(notes,[]);
});
