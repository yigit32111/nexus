import test from "node:test";
import assert from "node:assert/strict";
import {FixedWindowRateGate} from "../lib/core/fixed-window-rate-gate.ts";
import {chatRateDecision,distributedRateConfig} from "../lib/core/distributed-rate-gate.ts";
import {inspectCoreEnv} from "../scripts/check-env.mjs";
const id="01234567-89ab-cdef-0123-456789abcdef",other="01234567-89ab-cdef-0123-456789abcdee";
const env={NEXUS_DISTRIBUTED_RATE_ENABLED:"true",UPSTASH_REDIS_REST_URL:"https://fixture.upstash.io",UPSTASH_REDIS_REST_TOKEN:"fixture-private-token"};
const signal=new AbortController().signal;
test("disabled distributed mode uses the existing local gate without network calls",async()=>{
 const local=new FixedWindowRateGate(1);
 const never=()=>{assert.fail("unexpected Redis call")};
 assert.equal(await chatRateDecision(id,{},local,signal,never),"allowed");
 assert.equal(await chatRateDecision(id,{},local,signal,never),"limited");
 assert.equal(await chatRateDecision(other,{},local,signal,never),"allowed");
});
test("Redis adapter sends a single atomic command with stable opaque account key and no chat payload",async()=>{
 const keys=[];
 const fake=async(url,init)=>{
  assert.equal(url,"https://fixture.upstash.io");
  assert.equal(init.method,"POST");
  assert.equal(init.redirect,"error");
  assert.equal(init.headers.Authorization,"Bearer fixture-private-token");
  const [command,script,count,key]=JSON.parse(init.body);
  assert.equal(command,"EVAL");assert.equal(count,1);
  assert.match(script,/PX',60000/);assert.match(script,/count>=35/);
  assert.match(key,/^nexus:chat-rate:v1:[a-f0-9]{64}$/);
  assert.ok(!init.body.includes(id));keys.push(key);
  return Response.json({result:keys.length===2?0:1});
 };
 assert.equal(await chatRateDecision(id,env,new FixedWindowRateGate(),signal,fake),"allowed");
 assert.equal(await chatRateDecision(id,env,new FixedWindowRateGate(),signal,fake),"limited");
 assert.equal(await chatRateDecision(other,env,new FixedWindowRateGate(),signal,fake),"allowed");
 assert.equal(keys[0],keys[1]);assert.notEqual(keys[0],keys[2]);
});
test("enabled Redis gate never silently falls back on configuration, network or protocol failures",async()=>{
 const local=new FixedWindowRateGate(1);
 for(const result of [{result:-1},{result:"1"},{result:1,error:"unexpected"},{error:"ERR"}]){
  assert.equal(await chatRateDecision(id,env,local,signal,async()=>Response.json(result)),"unavailable");
 }
 for(const fetcher of [async()=>{throw Error("offline")},async()=>new Response("",{status:503}),async()=>new Response("x".repeat(1025))]){
  assert.equal(await chatRateDecision(id,env,local,signal,fetcher),"unavailable");
 }
 assert.equal(await chatRateDecision(id,{...env,UPSTASH_REDIS_REST_URL:"https://fixture.upstash.io.evil.test"},local,signal,async()=>{assert.fail("invalid origin")}),"unavailable");
 assert.equal(local.allow(id),true);
});
test("deployment preflight requires private credential and exact TLS REST origin when enabled",()=>{
 const base={NEXT_PUBLIC_SUPABASE_URL:"https://example.supabase.co",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"fixture"};
 assert.deepEqual(inspectCoreEnv({...base,...env}),[]);
 for(const url of ["http://fixture.upstash.io","https://fixture.upstash.io/path","https://fixture.upstash.io.evil.test","https://user@fixture.upstash.io"]){
  assert.equal(distributedRateConfig({...env,UPSTASH_REDIS_REST_URL:url}),null);
  assert.ok(inspectCoreEnv({...base,...env,UPSTASH_REDIS_REST_URL:url}).some(x=>x.includes("Upstash HTTPS REST origin")));
 }
 assert.ok(inspectCoreEnv({...base,...env,UPSTASH_REDIS_REST_TOKEN:""}).some(x=>x.includes("UPSTASH_REDIS_REST_TOKEN")));
 assert.ok(inspectCoreEnv({...base,NEXT_PUBLIC_UPSTASH_REDIS_REST_TOKEN:"fixture"}).some(x=>x.includes("publicly exposed Redis")));
});

test("local gate canonicalizes verified UUIDs like distributed storage",async()=>{
 const local=new FixedWindowRateGate(1);
 assert.equal(await chatRateDecision(id.toUpperCase(),{},local,signal),"allowed");
 assert.equal(await chatRateDecision(id,{},local,signal),"limited");
});

test("distributed gate fails closed without waiting on stalled cancel acknowledgments",{timeout:1000},async()=>{
 let cancelled=0;
 for(const status of [200,503]){
  const body=new ReadableStream({start(c){c.enqueue(new Uint8Array(1025));},cancel(){cancelled++;return new Promise(()=>{});}});
  assert.equal(await chatRateDecision(id,env,new FixedWindowRateGate(),signal,async()=>new Response(body,{status})),"unavailable");
 }
 assert.equal(cancelled,2);
});
test("aborted Redis request does not accept partial permission or wait for transport",{timeout:1000},async()=>{
 const ac=new AbortController();
 const body=new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('{"result":1}'));},cancel(){return new Promise(()=>{});}});
 const pending=chatRateDecision(id,env,new FixedWindowRateGate(),ac.signal,async()=>new Response(body));
 queueMicrotask(()=>ac.abort());
 assert.equal(await pending,"unavailable");
 const ac2=new AbortController();
 const stuck=chatRateDecision(id,env,new FixedWindowRateGate(),ac2.signal,()=>new Promise(()=>{}));
 queueMicrotask(()=>ac2.abort());assert.equal(await stuck,"unavailable");
});
