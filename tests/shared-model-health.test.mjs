import test from "node:test";
import assert from "node:assert/strict";
import {sharedHealthSnapshot,sanitizeHealthRows} from "../lib/core/shared-model-health.ts";
import {inspectCoreEnv} from "../scripts/check-env.mjs";
const env={NEXUS_DISTRIBUTED_HEALTH_ENABLED:"true",NEXUS_CACHE_REDIS_REST_URL:"https://health-fixture.upstash.io",NEXUS_CACHE_REDIS_REST_TOKEN:"fixture-token",NEXUS_CACHE_ENCRYPTION_KEY:"b".repeat(64)};
const now=Date.parse("2026-12-04T10:00:00Z");
const row={model_id:"provider/model:free",latency_ms:1200,failure_rate:0.2,samples:8,updated_at:new Date(now-1000).toISOString()};
test("shared health validates bounded content-free measurements",()=>{
 assert.deepEqual(sanitizeHealthRows([row,{...row,unexpected:"private"}],now),[row]);
 for(const patch of [{samples:0},{latency_ms:-1},{failure_rate:1.1},{model_id:"email@example.com"},{updated_at:new Date(now+1).toISOString()},{updated_at:new Date(now-86400000).toISOString()}])assert.deepEqual(sanitizeHealthRows([{...row,...patch}],now),[]);
 assert.equal(sanitizeHealthRows(Array(201).fill(row),now),undefined);
});
test("signed snapshot roundtrip preserves age and rejects tampering and stale replay",async()=>{
 let stored;
 const fetcher=async(url,init)=>{
  assert.equal(url,"https://health-fixture.upstash.io");
  const [op,key,value,px,ttl,nx]=JSON.parse(init.body);
  assert.match(key,/^nexus:health:v1:[a-f0-9]{64}$/);
  if(op==="SET"){
   assert.equal(px,"PX");assert.equal(ttl,"30000");assert.equal(nx,"NX");
   if(stored)return Response.json({result:null});
   stored=value;return Response.json({result:"OK"});
  }
  return Response.json({result:stored??null});
 };
 const cache=sharedHealthSnapshot(env,fetcher);
 assert.equal(await cache.put([row],now),true);
 assert.equal(await cache.put([row],now+1),false);
 assert.deepEqual(await cache.get(now+100),{rows:[row],created:now});
 assert.equal(await cache.get(now+30000),undefined);
 const altered=JSON.parse(stored);altered.payload=altered.payload.replace("1200","100");stored=JSON.stringify(altered);
 assert.equal(await cache.get(now+100),undefined);
});
test("health cache is optional and failures fall back to authoritative database reads",async()=>{
 const never=()=>assert.fail("unexpected network");
 for(const patch of [{NEXUS_DISTRIBUTED_HEALTH_ENABLED:"false"},{NEXUS_CACHE_ENCRYPTION_KEY:"invalid"},{UPSTASH_REDIS_REST_URL:env.NEXUS_CACHE_REDIS_REST_URL}])assert.equal(sharedHealthSnapshot({...env,...patch},never),undefined);
 const cache=sharedHealthSnapshot(env,async()=>{throw Error("offline")});
 assert.equal(await cache.get(now),undefined);
 assert.equal(await cache.put([row],now),false);
 const base={NEXT_PUBLIC_SUPABASE_URL:"https://example.supabase.co",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"fixture"};
 assert.deepEqual(inspectCoreEnv({...base,...env}),[]);
 assert.ok(inspectCoreEnv({...base,...env,NEXUS_CACHE_ENCRYPTION_KEY:""}).some(x=>x.includes("32-byte hex")));
});
