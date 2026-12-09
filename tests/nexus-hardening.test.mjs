import test from "node:test";
import assert from "node:assert/strict";
import {FixedWindowRateGate} from "../lib/core/fixed-window-rate-gate.ts";
import {readRawBody} from "../lib/core/raw-request-body.ts";
import {PrivateResponseCache} from "../lib/core/private-response-cache.ts";
const request=(body,headers={})=>new Request("https://example.com/webhook",{method:"POST",body,headers,...(body instanceof ReadableStream?{duplex:"half"}:{})});
test("local rate gate is bounded and cannot reset active quotas via other accounts",()=>{
 const gate=new FixedWindowRateGate(2,100,2);
 assert.equal(gate.allow("a",0),true);
 assert.equal(gate.allow("a",1),true);
 assert.equal(gate.allow("a",2),false);
 assert.equal(gate.allow("b",2),true);
 assert.equal(gate.allow("c",3),false);
 assert.equal(gate.allow("a",4),false);
 assert.equal(gate.allow("c",100),true);
 assert.equal(gate.allow("b",101),true);
});
test("signed body preserves exact bytes and rejects bad lengths",async()=>{
 const bytes=Uint8Array.from([0,1,255,128,195,169]);
 const valid=await readRawBody(request(bytes,{"content-length":"6"}),6);
 assert.deepEqual(valid,{ok:true,bytes});
 assert.deepEqual(await readRawBody(request(bytes),5),{ok:false,status:413});
 assert.deepEqual(await readRawBody(request(bytes,{"content-length":"7"}),6),{ok:false,status:413});
 assert.deepEqual(await readRawBody(request(bytes,{"content-length":"3"}),6),{ok:false,status:400});
 assert.deepEqual(await readRawBody(request(bytes,{"content-length":"invalid"}),6),{ok:false,status:400});
});
test("stalled signed body hits the read deadline",async()=>{
 let cancelled=false;
 const stream=new ReadableStream({start(controller){controller.enqueue(new Uint8Array([1]));},cancel(){cancelled=true;}});
 assert.deepEqual(await readRawBody(request(stream),10,15),{ok:false,status:408});
 assert.equal(cancelled,true);
});
test("LRU preserves a frequently read response, never extends its TTL",()=>{
 const c=new PrivateResponseCache(100,2);
 c.put("a","A",0);c.put("b","B",1);
 assert.equal(c.get("a",10),"A");
 c.put("c","C",11);
 assert.equal(c.get("b",12),undefined);
 assert.equal(c.get("a",99),"A");
 assert.equal(c.get("a",100),undefined);
});

import {auditMigrationNames,legacyMigration,legacyShortMigration} from "../scripts/audit-migrations.mjs";
test("migration audit flags duplicate versions and untracked legacy names",()=>{
 const result=auditMigrationNames([legacyMigration,"20261202000000_first.sql","20261202000000_second.sql","bad.sql"]);
 assert.equal(result.warnings.length,1);
 assert.equal(result.errors.length,2);
 assert.deepEqual(auditMigrationNames(["20261202000000_first.sql"]),{warnings:[],errors:[]});
 assert.equal(auditMigrationNames([legacyShortMigration,"20261124000000_collision.sql"]).errors.length,1);
 assert.equal(auditMigrationNames(["20261125_untracked.sql"]).errors.length,1);
});

import {inspectCoreEnv} from "../scripts/check-env.mjs";
test("environment preflight detects missing values and privileged public credentials",()=>{
 assert.equal(inspectCoreEnv({}).length,2);
 const env={NEXT_PUBLIC_SUPABASE_URL:"https://example.supabase.co",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"example"};
 assert.deepEqual(inspectCoreEnv(env),[]);
 assert.ok(inspectCoreEnv({...env,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"sb_secret_placeholder"}).length>0);
 assert.ok(inspectCoreEnv({...env,NEXT_PUBLIC_SUPABASE_URL:"http://example.com"}).length>0);
 assert.ok(inspectCoreEnv({...env,NEXT_PUBLIC_TEST_SECRET:"placeholder"}).length>0);
});

test("environment preflight checks credentials only for enabled durable features",()=>{
 const env={NEXT_PUBLIC_SUPABASE_URL:"https://example.supabase.co",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"example"};
 assert.deepEqual(inspectCoreEnv({...env,NEXUS_DURABLE_MEMORY_ENABLED:"false"}),[]);
 assert.match(inspectCoreEnv({...env,NEXUS_IMAGE_STORAGE_DELETE_ENABLED:"true"})[0],/NEXUS_IMAGE_STORAGE_DELETE_ENABLED.*server-only SUPABASE_SECRET_KEY/);
 const correlation={...env,NEXUS_PROVIDER_GENERATION_LOG_ENABLED:"true"};
 assert.match(inspectCoreEnv(correlation)[0],/NEXUS_PROVIDER_GENERATION_LOG_ENABLED.*server-only SUPABASE_SECRET_KEY/);
 assert.deepEqual(inspectCoreEnv({...correlation,SUPABASE_SECRET_KEY:"fixture-secret"}),[]);
 assert.deepEqual(inspectCoreEnv({...correlation,NEXUS_PROVIDER_GENERATION_LOG_ENABLED:"false"}),[]);
 const knowledge={...env,NEXUS_DURABLE_KNOWLEDGE_ENABLED:"true"};
 assert.equal(inspectCoreEnv(knowledge).length,3);
 assert.deepEqual(inspectCoreEnv({...knowledge,NEXUS_SEMANTIC_EMBEDDINGS:"true",NEXUS_EMBEDDING_KEY:"fixture",SUPABASE_SERVICE_ROLE_KEY:"fixture-role"}),[]);
});


test("rollout preflight rejects misspelled switches without leaking values",()=>{
 const env={NEXT_PUBLIC_SUPABASE_URL:"https://example.supabase.co",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"example"};
 assert.deepEqual(inspectCoreEnv({...env,NEXUS_DURABLE_MEMORY_ENABLED:"false",NEXUS_DURABLE_MEMORY_ALL_USERS:"true"}),[]);
 const issues=inspectCoreEnv({...env,NEXUS_DURABLE_MEMORY_ALL_USERS:"TRUE",NEXUS_IMAGE_STORAGE_WRITE_ENABLED:"yes"});
 assert.equal(issues.length,2);
 assert.ok(issues.every(issue=>issue.endsWith("must be true or false")));
 assert.ok(!issues.join(" ").includes("TRUE"));
});

test("rollout preflight accepts only distinct bounded canary account UUIDs",()=>{
 const env={NEXT_PUBLIC_SUPABASE_URL:"https://example.supabase.co",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"example"};
 const a="00000000-0000-4000-8000-00000000000a";
 const b="00000000-0000-4000-8000-00000000000b";
 for(const value of ["",a,a+", "+b])assert.deepEqual(inspectCoreEnv({...env,NEXUS_ALPHA4_CANARY_ACCOUNT_IDS:value}),[]);
 for(const value of ["invalid",a+","+a.toUpperCase(),a+","+b+","+a,a+","," ".repeat(101)]){
  const issues=inspectCoreEnv({...env,NEXUS_ALPHA4_CANARY_ACCOUNT_IDS:value});
  assert.equal(issues.length,1);
  assert.equal(issues[0],"NEXUS_ALPHA4_CANARY_ACCOUNT_IDS must contain at most two distinct UUIDs");
 }
});

test("rollout preflight reports only public provider credential names",()=>{
 const env={NEXT_PUBLIC_SUPABASE_URL:"https://example.supabase.co",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"example"};
 const credential="synthetic-value-never-log";
 assert.deepEqual(inspectCoreEnv({...env,OPENROUTER_API_KEY:credential}),[]);
 const issues=inspectCoreEnv({...env,NEXT_PUBLIC_OPENROUTER_API_KEY:credential,NEXT_PUBLIC_NEXUS_EMBEDDING_KEY:credential});
 assert.equal(issues.length,2);
 assert.ok(issues.every(issue=>issue.startsWith("Unexpected publicly exposed provider credential: NEXT_PUBLIC_")));
 assert.ok(!issues.join(" ").includes(credential));
});


test("response cache bounds aggregate UTF-8 bytes and evicts least recently used",()=>{
 const c=new PrivateResponseCache(100,10,12);
 c.put("a","şş",0);c.put("b","öö",1);
 assert.equal(c.get("a",2),"şş");
 c.put("c","ğğ",3);
 assert.equal(c.get("a",4),"şş");
 assert.equal(c.get("b",4),undefined);
 assert.equal(c.get("c",4),"ğğ");
});
test("response cache updates and expiry release byte capacity",()=>{
 const c=new PrivateResponseCache(10,10,10);
 c.put("a","123456",0);c.put("a","1",1);
 c.put("b","1234567",2);
 assert.equal(c.get("a",3),"1");
 assert.equal(c.get("b",3),"1234567");
 assert.equal(c.get("a",11),undefined);
 c.put("c","123456789",12);
 assert.equal(c.get("c",12),"123456789");
 assert.equal(c.get("b",12),undefined);
});
test("oversized or invalid response cache writes do not evict valid entries",()=>{
 const c=new PrivateResponseCache(100,10,8);
 c.put("a","ok",0);
 c.put("a","ş".repeat(5),1);
 c.put("b","bad",NaN);
 c.put("x".repeat(257),"bad",1);
 assert.equal(c.get("a",2),"ok");
 assert.equal(c.get("a",NaN),undefined);
 assert.equal(c.get("b",2),undefined);
 assert.equal(c.get("a",3),"ok");
});
test("response cache account keys remain isolated under byte eviction",()=>{
 const c=new PrivateResponseCache(100,10,140);
 const a=c.key("account-a","same"),b=c.key("account-b","same");
 c.put(a,"first",0);c.put(b,"second",1);
 assert.equal(c.get(a,2),"first");
 assert.equal(c.get(b,2),"second");
 assert.equal(c.get(c.key("account-c","same"),2),undefined);
});
