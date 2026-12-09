import test from "node:test";
import assert from "node:assert/strict";
import {createCanvasCloudHandlers} from "../lib/workspace/canvas-cloud-http.ts";
import {initializeCanvasVersions} from "../lib/workspace/canvas-versions.ts";
const origin="https://nexus.fixture.test", a="00000000-0000-4000-8000-000000000001", b="00000000-0000-4000-8000-000000000002";
const env={NEXUS_CANVAS_CLOUD_ENABLED:"true",NEXUS_CANVAS_CLOUD_ALL_USERS:"true",NEXT_PUBLIC_APP_URL:origin};
const document=initializeCanvasVersions({title:"test.txt",language:"text",content:"fixture"},"first",1);
function fixture(flags=env,ownerId=null){
 let user=null,fail=false;
 const rows=new Map(),calls=[];
 const h=createCanvasCloudHandlers({env:flags,verifiedUser:async()=>user,isOwner:id=>id===ownerId,
  read:async(account)=>{calls.push(["read",account.id]);return fail?{data:null,error:true}:{data:rows.get(account.id)??null,error:null};},
  write:async(account,snapshot)=>{calls.push(["write",account.id]);if(fail)return {data:null,error:true};
   const rev=rows.get(account.id)?.revision??0;
   if(rev!==snapshot.revision)return {data:null,error:null};
   rows.set(account.id,{revision:rev+1,doc:structuredClone(snapshot.doc)});
   return {data:rev+1,error:null};
  }
 });
 return {rows,calls,user:v=>user=v,fail:()=>fail=true,call:async(expected,body,extra={})=>{
  const method=body===undefined?"GET":"POST";
  const req=new Request(origin+"/api/canvas/cloud",{method,headers:{...(expected?{"X-Nexus-Canvas-Account":expected}:{}),...(method==="POST"?{"Content-Type":"application/json",Origin:origin,"Sec-Fetch-Site":"same-origin"}:{}),...extra},...(method==="POST"?{body:JSON.stringify(body)}:{})});
  const response=await h[method](req);
  assert.equal(response.headers.get("cache-control"),"private, no-store");
  return [response.status,await response.json()];
 }};
}
test("cloud Canvas is disabled by default and rejects unverified or mismatched accounts",async()=>{
 const off=fixture({});off.user({id:a});assert.equal((await off.call(a))[0],503);
 const f=fixture();
 assert.equal((await f.call(a))[0],401);
 f.user({id:a,is_anonymous:true});assert.equal((await f.call(a))[0],401);
 f.user({id:a});assert.equal((await f.call(b))[0],409);
 assert.equal((await f.call(a,{revision:0,doc:document,user_id:b}))[0],400);
 assert.equal((await f.call(a,{revision:0,doc:document},{Origin:"https://wrong.invalid"}))[0],403);
 assert.deepEqual(f.calls,[]);
});
test("a second account never receives or overwrites another account's snapshot",async()=>{
 const f=fixture();f.user({id:a});
 assert.deepEqual(await f.call(a),[200,{revision:0,doc:null}]);
 assert.deepEqual(await f.call(a,{revision:0,doc:document}),[200,{revision:1}]);
 f.user({id:b});
 assert.deepEqual(await f.call(b),[200,{revision:0,doc:null}]);
 assert.equal((await f.call(a,{revision:1,doc:null}))[0],409);
 f.user({id:a});
 assert.deepEqual(await f.call(a),[200,{revision:1,doc:document}]);
});
test("deleting a cloud snapshot advances revision and blocks stale restoration",async()=>{
 const f=fixture();f.user({id:a});
 assert.equal((await f.call(a,{revision:0,doc:document}))[0],200);
 assert.deepEqual(await f.call(a,{revision:1,doc:null}),[200,{revision:2}]);
 assert.equal((await f.call(a,{revision:1,doc:document}))[0],409);
 assert.equal((await f.call(a,{revision:0,doc:document}))[0],409);
 assert.deepEqual(await f.call(a),[200,{revision:2,doc:null}]);
});
test("invalid documents and database failures do not appear as successful writes",async()=>{
 const f=fixture();f.user({id:a});
 assert.equal((await f.call(a,{revision:0,doc:{...document,activeVersionIndex:9}}))[0],400);
 f.fail();
 assert.equal((await f.call(a))[0],503);
 assert.equal((await f.call(a,{revision:0,doc:document}))[0],503);
 assert.equal(f.rows.size,0);
});

test("Canvas rollout requires the master switch plus owner, explicit canary or all-users authorization",async()=>{
 const preview={NEXUS_CANVAS_CLOUD_ENABLED:"true",NEXT_PUBLIC_APP_URL:origin};
 const f=fixture(preview,a);
 f.user({id:b});assert.deepEqual(await f.call(b),[503,{error:"disabled"}]);
 assert.equal(f.calls.length,0);
 f.user({id:a});assert.deepEqual(await f.call(a),[200,{revision:0,doc:null}]);
 const c=fixture({...preview,NEXUS_ALPHA4_CANARY_ACCOUNT_IDS:b});
 c.user({id:b});assert.equal((await c.call(b))[0],200);
 c.user({id:a});assert.equal((await c.call(a))[0],503);
 const invalid=fixture({...preview,NEXUS_ALPHA4_CANARY_ACCOUNT_IDS:b+","+b});
 invalid.user({id:b});assert.equal((await invalid.call(b))[0],503);
 const off=fixture({...env,NEXUS_CANVAS_CLOUD_ENABLED:"false"},a);
 off.user({id:a});assert.equal((await off.call(a))[0],503);
 assert.equal(off.calls.length,0);
});
