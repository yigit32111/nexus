import test from "node:test";
import assert from "node:assert/strict";
import {cacheReadiness} from "../scripts/cache-readiness.mjs";
import {allowedCacheCommand} from "../lib/core/render-cache-redis.ts";
const env={NEXUS_RENDER_CACHE_REDIS_URL:"redis://red-abcdefghijklmnopqrst:6379",NEXUS_RENDER_CACHE_ENCRYPTION_KEY:"b".repeat(64),NEXUS_DISTRIBUTED_CACHE_ENABLED:"true",NEXUS_DISTRIBUTED_RESEARCH_CACHE_ENABLED:"true"};
test("startup probe verifies both namespaces with fresh encrypted keys",async()=>{
 const store=new Map();
 const command=async(host,args,signal)=>{
  assert.equal(host,"red-abcdefghijklmnopqrst");
  assert.ok(allowedCacheCommand(args));assert.equal(signal.aborted,false);
  if(args[0]==="SET"){assert.ok(!args[2].includes("nexus-cache-readiness"));store.set(args[1],args[2]);return "OK";}
  return store.get(args[1]);
 };
 assert.deepEqual(await cacheReadiness(env,command),{status:"passed",checks:[{namespace:"response",status:"passed"},{namespace:"research",status:"passed"}]});
 await cacheReadiness(env,command);
 assert.equal(store.size,4);
});
test("disabled, malformed and unavailable cache never blocks application startup",async()=>{
 assert.deepEqual(await cacheReadiness({},()=>assert.fail()),{status:"skipped",checks:[]});
 assert.equal((await cacheReadiness({...env,NEXUS_RENDER_CACHE_ENCRYPTION_KEY:"bad"},()=>assert.fail())).status,"configuration_invalid");
 const result=await cacheReadiness(env,async()=>undefined);
 assert.equal(result.status,"degraded");assert.ok(result.checks.every(x=>x.status==="write_failed"));
 const corrupted=await cacheReadiness(env,async(_,args)=>args[0]==="SET"?"OK":"invalid");
 assert.ok(corrupted.checks.every(x=>x.status==="read_failed"));
});

test("health readiness uses isolated expiring NX keys and verifies signed values",async()=>{
 const store=new Map(),health={...env,NEXUS_DISTRIBUTED_CACHE_ENABLED:"false",NEXUS_DISTRIBUTED_RESEARCH_CACHE_ENABLED:"false",NEXUS_DISTRIBUTED_HEALTH_ENABLED:"true"};
 const command=async(_host,args)=>{
  assert.match(args[1],/^nexus:health:v1:[a-f0-9]{64}$/);
  assert.ok(allowedCacheCommand(args));
  if(args[0]==="SET"){assert.deepEqual(args.slice(3),["PX","30000","NX"]);assert.ok(!store.has(args[1]));store.set(args[1],args[2]);return "OK";}
  return store.get(args[1]);
 };
 assert.deepEqual(await cacheReadiness(health,command),{status:"passed",checks:[{namespace:"health",status:"passed"}]});
 await cacheReadiness(health,command);assert.equal(store.size,2);
 const tampered=async(h,args)=>args[0]==="SET"?command(h,args):JSON.stringify({payload:"forged",mac:"0".repeat(64)});
 assert.equal((await cacheReadiness(health,tampered)).checks[0].status,"read_failed");
});
