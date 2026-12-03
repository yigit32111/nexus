import test from "node:test";
import assert from "node:assert/strict";
import {createMemoryHandlers} from "../lib/workspace/memory-http.ts";
const a="80000000-0000-4000-8000-000000000001",b="80000000-0000-4000-8000-000000000002";
const origin="https://nexus.fixture.test";
const row=(id,text)=>({id,text,category:"Proje",approved:true,createdAt:123});
const recordA=row("a","A fictional project"),recordB=row("b","B fictional project");
const flags={NEXUS_DURABLE_MEMORY_ENABLED:"true",NEXUS_DURABLE_MEMORY_ALL_USERS:"true",NEXT_PUBLIC_APP_URL:origin};
function fixture(env=flags){
 let account=null,failRead=false,failWrite=false;
 const data=new Map(),calls=[];
 const handlers=createMemoryHandlers({
  env,verifiedUser:async()=>typeof account==="string"?{id:account}:account,isOwner:id=>id===a,
  read:async(user)=>{calls.push(["read",user.id]);return failRead?{data:null,error:new Error("offline")}:{data:structuredClone(data.get(user.id)??null),error:null};},
  write:async(user,snapshot)=>{calls.push(["write",user.id]);if(failWrite)return {data:null,error:new Error("offline")};
   const current=data.get(user.id)?.revision??0;
   if(current!==snapshot.revision)return {data:null,error:null};
   data.set(user.id,{revision:current+1,records:structuredClone(snapshot.records)});return {data:current+1,error:null};
  }
 });
 async function call(expected,body,headers={}){
  const response=await handlers[body===undefined?"GET":"POST"](new Request(origin+"/api/memory",{method:body===undefined?"GET":"POST",headers:{...(expected?{"X-Nexus-Memory-Account":expected}:{}),...(body===undefined?{}:{"Content-Type":"application/json",Origin:origin,"Sec-Fetch-Site":"same-origin"}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}));
  assert.equal(response.headers.get("cache-control"),"private, no-store");
  return [response.status,await response.json()];
 }
 return {call,data,calls,user:id=>account=id,failRead:()=>failRead=true,failWrite:()=>failWrite=true};
}
test("flags, authentication and expected-account guard precede every storage operation",async()=>{
 const off=fixture({NEXUS_DURABLE_MEMORY_ALL_USERS:"true"});off.user(a);
 assert.deepEqual(await off.call(a),[503,{error:"disabled"}]);
 const ownerOnly=fixture({...flags,NEXUS_DURABLE_MEMORY_ALL_USERS:"false"});ownerOnly.user(b);
 assert.deepEqual(await ownerOnly.call(b),[503,{error:"disabled"}]);
 const f=fixture();
 for(const body of [undefined,{revision:0,records:[]}]){
  f.user(null);assert.deepEqual(await f.call(a,body),[401,{error:"unauthorized"}]);
  f.user({id:a,is_anonymous:true});assert.deepEqual(await f.call(a,body),[401,{error:"unauthorized"}]);
  f.user(a);assert.deepEqual(await f.call(b,body),[409,{error:"account_changed"}]);
  assert.deepEqual(await f.call(undefined,body),[409,{error:"account_changed"}]);
 }
 assert.deepEqual(await f.call(a,{revision:0,records:[],user_id:b}),[400,{error:"invalid_request"}]);
 assert.deepEqual(await f.call(a,{revision:0,records:[]},{Origin:"https://attacker.invalid"}),[403,{error:"invalid_origin"}]);
 assert.deepEqual(f.calls,[]);
});
test("two verified accounts are independent; deletion survives an old device and does not affect account B",async()=>{
 const f=fixture();f.user(a);
 assert.deepEqual(await f.call(a),[200,{revision:0,records:[]}]);
 assert.deepEqual(await f.call(a,{revision:0,records:[recordA]}),[200,{revision:1}]);
 f.user(b);
 assert.deepEqual(await f.call(b),[200,{revision:0,records:[]}]);
 assert.deepEqual(await f.call(b,{revision:0,records:[recordB]}),[200,{revision:1}]);
 assert.deepEqual(await f.call(a),[409,{error:"account_changed"}]);
 f.user(a);
 assert.deepEqual(await f.call(a,{revision:1,records:[]}),[200,{revision:2}]);
 assert.deepEqual(await f.call(a,{revision:1,records:[recordA]}),[409,{error:"revision_conflict"}]);
 assert.deepEqual(await f.call(a,{revision:0,records:[recordA]}),[409,{error:"revision_conflict"}]);
 assert.deepEqual(await f.call(a),[200,{revision:2,records:[]}]);
 f.user(b);
 assert.deepEqual(await f.call(b),[200,{revision:1,records:[recordB]}]);
 assert.deepEqual(await f.call(a,{revision:2,records:[]}),[409,{error:"account_changed"}]);
});
test("a failed read never appears absent; failed writes never appear acknowledged",async()=>{
 const f=fixture();f.user(a);
 f.failRead();f.failWrite();
 assert.deepEqual(await f.call(a),[503,{error:"memory_unavailable"}]);
 assert.deepEqual(await f.call(a,{revision:0,records:[recordA]}),[503,{error:"memory_unavailable"}]);
 assert.equal(f.data.size,0);
});
