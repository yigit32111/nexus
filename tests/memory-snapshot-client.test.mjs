import test from "node:test";
import assert from "node:assert/strict";
import {loadMemorySnapshot,saveMemorySnapshot} from "../lib/workspace/memory-snapshot-client.ts";
const account="00000000-0000-4000-8000-000000000001";
const record={id:"fixture-1",text:"Example project",category:"Proje",approved:true,createdAt:123};
test("snapshot read carries expected account and distinguishes absence from errors",async()=>{
 const load=await loadMemorySnapshot(account,undefined,async(url,init)=>{
  assert.equal(url,"/api/memory");assert.equal(init.method,"GET");assert.equal(init.headers["X-Nexus-Memory-Account"],account);
  assert.equal(init.cache,"no-store");assert.equal(init.credentials,"same-origin");return Response.json({revision:0,records:[]});
 });
 assert.deepEqual(load,{ok:true,value:{revision:0,records:[]}});
 assert.deepEqual(await loadMemorySnapshot(account,undefined,async()=>Response.json({error:"disabled"},{status:503})),{ok:false,reason:"disabled"});
 assert.deepEqual(await loadMemorySnapshot(account,undefined,async()=>Response.json({revision:0,records:[record]})),{ok:false,reason:"invalid"});
});
test("write is explicit and account scoped; only acknowledged next revision is success",async()=>{
 let calls=0;
 const result=await saveMemorySnapshot(account,{revision:4,records:[record]},undefined,async(url,init)=>{
  calls++;assert.equal(url,"/api/memory");assert.equal(init.method,"POST");assert.equal(init.headers["X-Nexus-Memory-Account"],account);
  assert.deepEqual(JSON.parse(init.body),{revision:4,records:[record]});
  return Response.json({revision:5});
 });
 assert.deepEqual(result,{ok:true,value:5});assert.equal(calls,1);
 assert.deepEqual(await saveMemorySnapshot(account,{revision:4,records:[]},undefined,async()=>Response.json({revision:4})),{ok:false,reason:"unavailable"});
});
test("revision conflict and account change never trigger automatic retry",async()=>{
 for(const [error,reason] of [["revision_conflict","conflict"],["account_changed","account_changed"]]){
  let calls=0;
  const result=await saveMemorySnapshot(account,{revision:4,records:[]},undefined,async()=>{calls++;return Response.json({error},{status:409});});
  assert.deepEqual(result,{ok:false,reason});assert.equal(calls,1);
 }
});
test("unknown network result fails closed; invalid account or records never sent",async()=>{
 let calls=0;
 const fetcher=async()=>{calls++;throw Error("network");};
 assert.deepEqual(await saveMemorySnapshot(account,{revision:2,records:[]},undefined,fetcher),{ok:false,reason:"unavailable"});
 assert.deepEqual(await loadMemorySnapshot("invalid",undefined,fetcher),{ok:false,reason:"invalid"});
 assert.deepEqual(await saveMemorySnapshot(account,{revision:-1,records:[]},undefined,fetcher),{ok:false,reason:"invalid"});
 assert.equal(calls,1);
});
