import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {distributedResponseCache} from "../lib/core/distributed-response-cache.ts";
import {inspectCoreEnv} from "../scripts/check-env.mjs";
const id="01234567-89ab-cdef-0123-456789abcdef",other="01234567-89ab-cdef-0123-456789abcdee",digest="a".repeat(64);
const env={NEXUS_DISTRIBUTED_CACHE_ENABLED:"true",NEXUS_CACHE_REDIS_REST_URL:"https://cache-fixture.upstash.io",NEXUS_CACHE_REDIS_REST_TOKEN:"fixture-cache-token",NEXUS_CACHE_ENCRYPTION_KEY:"b".repeat(64)};
const signal=new AbortController().signal;
test("shared cache transfers only encrypted values and uses separate account keys",async()=>{
 const stored=new Map();
 const reply="Atom, maddenin temel yapı birimidir.";
 const fetcher=async(url,init)=>{
  assert.equal(url,"https://cache-fixture.upstash.io");
  assert.equal(init.headers.Authorization,"Bearer fixture-cache-token");
  assert.equal(init.redirect,"error");
  assert.ok(!init.body.includes(reply)&&!init.body.includes(id));
  const [op,key,value,px,ttl]=JSON.parse(init.body);
  assert.match(key,/^nexus:response:v1:[a-f0-9]{64}$/);
  if(op==="SET"){assert.equal(px,"PX");assert.equal(ttl,"120000");stored.set(key,value);return Response.json({result:"OK"});}
  assert.equal(op,"GET");return Response.json({result:stored.get(key)??null});
 };
 const a=distributedResponseCache(env,id,digest,signal,fetcher);
 const b=distributedResponseCache(env,other,digest,signal,fetcher);
 assert.ok(a&&b);assert.equal(await a.get(),undefined);
 assert.equal(await a.put(reply),true);assert.equal(await a.get(),reply);
 assert.equal(await b.get(),undefined);
});
test("disabled, invalid or shared security-counter database configs never contact Redis",()=>{
 const never=()=>{assert.fail("unexpected network access")};
 for(const patch of [{NEXUS_DISTRIBUTED_CACHE_ENABLED:"false"},{NEXUS_CACHE_ENCRYPTION_KEY:"invalid"},{NEXUS_CACHE_REDIS_REST_URL:"http://cache-fixture.upstash.io"},{UPSTASH_REDIS_REST_URL:env.NEXUS_CACHE_REDIS_REST_URL,UPSTASH_REDIS_REST_TOKEN:"rate-token"}]){
  assert.equal(distributedResponseCache({...env,...patch},id,digest,signal,never),undefined);
 }
});
test("network, protocol and malformed encrypted cache failures become misses, not authorization bypasses",async()=>{
 for(const fetcher of [async()=>{throw Error("offline")},async()=>new Response("",{status:503}),async()=>Response.json({result:"not-an-envelope"}),async()=>new Response("x".repeat(16385)),async()=>Response.json({result:"OK",error:"unexpected"})]){
  const cache=distributedResponseCache(env,id,digest,signal,fetcher);
  assert.equal(await cache.get(),undefined);assert.equal(await cache.put("Yanıt"),false);
 }
});
test("shared cache preflight and route preserve existing free quota and explicit opt-in",()=>{
 const base={NEXT_PUBLIC_SUPABASE_URL:"https://example.supabase.co",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"fixture"};
 assert.deepEqual(inspectCoreEnv({...base,...env}),[]);
 assert.ok(inspectCoreEnv({...base,...env,UPSTASH_REDIS_REST_URL:env.NEXUS_CACHE_REDIS_REST_URL}).some(x=>x.includes("separate Redis database")));
 assert.ok(inspectCoreEnv({...base,...env,NEXUS_CACHE_ENCRYPTION_KEY:""}).some(x=>x.includes("32-byte hex")));
 const route=readFileSync(new URL("../app/api/chat/route.ts",import.meta.url),"utf8");
 const key=route.indexOf("const responseCacheKey=cacheEligible?");
 const shared=route.indexOf("const sharedCache=responseCacheKey&&user.is_anonymous!==true&&preferences.responseCache===true");
 const hit=route.indexOf("const hit=privateResponseCache.get(responseCacheKey)??await sharedCache?.get()");
 const quota=route.indexOf("reserveRequest(user.id,\"chat\",0)",hit);
 const returned=route.indexOf("return cachedChatResponse(",quota);
 assert.ok(key>=0&&key<shared&&shared<hit&&hit<quota&&quota<returned);
 assert.match(route,/if\(outcome.cacheable&&!clientCancelled\)await sharedCache\?\.put\(fullReply\)/);
 assert.match(route,/outcome.cacheable\?sharedCache\?\.put\(reply\):undefined/);
});
