import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {distributedResponseCache} from "../lib/core/distributed-response-cache.ts";
import {PrivateResponseCache,lazyResponseCache} from "../lib/core/private-response-cache.ts";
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

test("local cache hits skip shared policy and transport initialization entirely",async()=>{
 const local=new PrivateResponseCache();
 const key=local.key(id,"fixture");
 local.put(key,"answer",0);
 let factories=0;
 const remote=lazyResponseCache(()=>{factories++;return {get:async()=>assert.fail("unexpected read"),put:async()=>assert.fail("unexpected write")};});
 for(let i=0;i<100;i++)assert.equal(local.get(key,i)??await remote.get(),"answer");
 assert.equal(factories,0);
});
test("shared transport is initialized once per request on a miss or eligible write",async()=>{
 let factories=0,reads=0,writes=0;
 const remote=lazyResponseCache(()=>{factories++;return {get:async()=>{reads++;return undefined;},put:async()=>{writes++;return true;}};});
 assert.equal(factories,0);
 assert.equal(await remote.get(),undefined);
 assert.equal(await remote.put("answer"),true);
 assert.deepEqual([factories,reads,writes],[1,1,1]);
 const writeOnly=lazyResponseCache(()=>{factories++;return {get:async()=>assert.fail("unexpected read"),put:async()=>true};});
 assert.equal(await writeOnly.put("answer"),true);
 assert.equal(factories,2);
});
test("disabled shared cache stays disabled for the request",async()=>{
 let factories=0;
 const remote=lazyResponseCache(()=>{factories++;return undefined;});
 assert.equal(await remote.get(),undefined);
 assert.equal(await remote.put("answer"),false);
 assert.equal(factories,1);
});
test("route defers shared definition policy until the optional transport is needed",()=>{
 const route=readFileSync(new URL("../app/api/chat/route.ts",import.meta.url),"utf8");
 assert.match(route,/lazyResponseCache\(\(\)=>distributedDefinitionAllowed\(latestUserQuery,body.messages\)\?distributedResponseCache/);
});
