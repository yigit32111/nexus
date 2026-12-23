import test from "node:test";
import assert from "node:assert/strict";
import {matchesCanvasCopy,readCanvasCloud,writeCanvasCloud} from "../lib/workspace/canvas-cloud-client.ts";
import {initializeCanvasVersions} from "../lib/workspace/canvas-versions.ts";
const signal=()=>new AbortController().signal;
const doc=initializeCanvasVersions({title:"sample.txt",language:"text",content:"fixture"},"first",1);
test("Canvas cloud client sends verified-account guard and explicit revision",async()=>{
 const fetcher=async(url,init)=>{
  assert.equal(url,"/api/canvas/cloud");
  assert.equal(init.headers["X-Nexus-Canvas-Account"],"account-a");
  assert.equal(init.cache,"no-store");
  if(init.method==="POST"){assert.deepEqual(JSON.parse(init.body),{revision:1,doc});return Response.json({revision:2});}
  return Response.json({revision:1,doc});
 };
 assert.deepEqual(await readCanvasCloud("account-a",signal(),fetcher),{ok:true,value:{revision:1,doc}});
 assert.deepEqual(await writeCanvasCloud("account-a",1,doc,signal(),fetcher),{ok:true,value:2});
});
test("cloud deletes are revisioned and stale requests never report success",async()=>{
 const f=async(url,init)=>{assert.deepEqual(JSON.parse(init.body),{revision:2,doc:null});return Response.json({error:"revision_conflict"},{status:409});};
 assert.deepEqual(await writeCanvasCloud("account-a",2,null,signal(),f),{ok:false,reason:"conflict"});
 assert.deepEqual(await writeCanvasCloud("account-a",2,null,signal(),async()=>Response.json({revision:3})),{ok:true,value:3});
 assert.deepEqual(await writeCanvasCloud("account-a",2,null,signal(),async()=>Response.json({revision:2})),{ok:false,reason:"invalid"});
});
test("cloud read distinguishes disabled, unavailable and malformed snapshots",async()=>{
 for(const [error,expected] of [["disabled","disabled"],["canvas_unavailable","unavailable"]]){
  assert.deepEqual(await readCanvasCloud("a",signal(),async()=>Response.json({error},{status:503})),{ok:false,reason:expected});
 }
 assert.deepEqual(await readCanvasCloud("a",signal(),async()=>Response.json({revision:0,doc})),{ok:false,reason:"invalid"});
 assert.deepEqual(await readCanvasCloud("a",signal(),async()=>Response.json({revision:0,doc:null})),{ok:true,value:{revision:0,doc:null}});
});
test("invalid draft or cancelled operation never triggers a request",async()=>{
 let calls=0;const f=async()=>{calls++;throw Error("unexpected");};
 assert.deepEqual(await writeCanvasCloud("a",0,{...doc,activeVersionIndex:9},signal(),f),{ok:false,reason:"invalid"});
 const c=new AbortController();c.abort();
 assert.deepEqual(await readCanvasCloud("a",c.signal,f),{ok:false,reason:"unavailable"});
 assert.equal(calls,0);
});

test("a delayed acknowledgement covers the submitted snapshot, never intervening edits",async()=>{
 let release;
 const pending=new Promise(resolve=>{release=resolve});
 let copy;
 const saving=writeCanvasCloud("account-a",2,doc,signal(),async(_url,init)=>{
  copy=JSON.parse(init.body).doc;
  await pending;
  return Response.json({revision:3});
 });
 const edited={...doc,content:"edited while uploading"};
 release();
 assert.deepEqual(await saving,{ok:true,value:3});
 assert.equal(matchesCanvasCopy(edited,copy),false);
 assert.equal(matchesCanvasCopy({...edited,content:doc.content},copy),true);
});

test("cloud comparison includes the filename, language, version history and selected version",()=>{
 const second={id:"second",label:"v2",content:"next",createdAt:2};
 const copy={...doc,versions:[...doc.versions,second]};
 assert.equal(matchesCanvasCopy(copy,structuredClone(copy)),true);
 assert.equal(matchesCanvasCopy(doc,copy),false);
 for(const changes of [{title:"other"},{language:"html"},{content:"other"},{activeVersionIndex:1}]){
  assert.equal(matchesCanvasCopy({...copy,...changes},copy),false);
 }
 for(const changes of [{id:"other"},{createdAt:3},{content:"other"}]){
  assert.equal(matchesCanvasCopy({...copy,versions:[...doc.versions,{...second,...changes}]},copy),false);
 }
});
