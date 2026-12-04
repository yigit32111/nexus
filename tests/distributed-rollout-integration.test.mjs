import test from "node:test";
import assert from "node:assert/strict";
import {inspectCoreEnv} from "../scripts/check-env.mjs";
import {readFileSync} from "node:fs";
const flags=["NEXUS_DISTRIBUTED_CACHE_ENABLED","NEXUS_DISTRIBUTED_RESEARCH_CACHE_ENABLED","NEXUS_DISTRIBUTED_HEALTH_ENABLED"];
const base={NEXT_PUBLIC_SUPABASE_URL:"https://example.supabase.co",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"fixture"};
const config={NEXUS_CACHE_REDIS_REST_URL:"https://cache-fixture.upstash.io",NEXUS_CACHE_REDIS_REST_TOKEN:"fixture",NEXUS_CACHE_ENCRYPTION_KEY:"a".repeat(64)};
test("distributed features remain independently opt-in and require isolated cache credentials in every combination",()=>{
 const example=readFileSync(new URL("../.env.example",import.meta.url),"utf8");
 for(const flag of flags){
  assert.ok(example.split("\n").includes(flag+"=false"));
  assert.ok(inspectCoreEnv({...base,[flag]:"typo"}).some(x=>x.includes(flag)));
 }
 for(let mask=0;mask<8;mask++){
  const switches=Object.fromEntries(flags.map((flag,i)=>[flag,mask&(1<<i)?"true":"false"]));
  assert.deepEqual(inspectCoreEnv({...base,...config,...switches}),[]);
  if(mask){
   assert.ok(inspectCoreEnv({...base,...switches}).some(x=>x.includes("NEXUS_CACHE_REDIS_REST_TOKEN")));
   assert.ok(inspectCoreEnv({...base,...config,...switches,UPSTASH_REDIS_REST_URL:config.NEXUS_CACHE_REDIS_REST_URL}).some(x=>x.includes("separate Redis")));
  }else assert.deepEqual(inspectCoreEnv({...base,...switches}),[]);
 }
});
