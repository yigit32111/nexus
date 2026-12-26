import test from "node:test";
import assert from "node:assert/strict";
import {readCloudChatChanges} from "../lib/chat/cloud-changes.ts";
const account="account-a",date=new Date(2000).toISOString();
const row=(id,extra={})=>({id,user_id:account,updated_at:date,...extra});
function fixture(results){
 const calls=[];let i=0;
 const client={from(table){
  const call={table,filters:[]};calls.push(call);
  const q={then(resolve,reject){const value=results[i++];return Promise.resolve().then(()=>typeof value==="function"?value():value).then(resolve,reject);}};
  for(const name of ["select","eq","order","limit","gt","in","abortSignal"])q[name]=(...args)=>{call.filters.push([name,...args]);return q;};
  return q;
 }};
 return {client,calls};
}
const ok=data=>({data,error:null});
const read=(f,local=[],signal=new AbortController().signal)=>readCloudChatChanges(f.client,account,local,signal);
test("unchanged index requests no full message payloads",async()=>{
 const f=fixture([ok([row("a"),row("b")])]);
 assert.deepEqual(await read(f,[{id:"a",updatedAt:2000},{id:"b",updatedAt:3000}]),[]);
 assert.equal(f.calls.length,1);
 assert.deepEqual(f.calls[0].filters[0],["select","id,user_id,updated_at"]);
});
test("fetches only changed and new account rows and rejects foreign or unsolicited payload rows",async()=>{
 const f=fixture([ok([row("a"),row("b"),row("c"),row("foreign",{user_id:"other"}),row("bad",{updated_at:"invalid"})]),ok([row("b",{messages:["updated"]}),row("c"),row("a"),row("b"),row("foreign",{user_id:"other"})])]);
 assert.deepEqual((await read(f,[{id:"a",updatedAt:2000},{id:"b",updatedAt:1000}])).map(r=>r.id),["b","c"]);
 assert.ok(f.calls.every(c=>c.filters.some(v=>v[0]==="eq"&&v[1]==="user_id"&&v[2]===account)));
 assert.deepEqual(f.calls[1].filters.find(v=>v[0]==="in"),["in","id",["b","c"]]);
});
test("large changes use at most the index and a bounded full read",async()=>{
 const rows=Array.from({length:101},(_,i)=>row(String(i)));
 const f=fixture([ok(rows),ok(rows)]);
 assert.equal((await read(f)).length,101);
 assert.equal(f.calls.length,2);
 assert.ok(!f.calls[1].filters.some(v=>v[0]==="in"));
});
test("bounded batches and failed payload reads do not return a partial refresh",async()=>{
 const rows=Array.from({length:51},(_,i)=>row(String(i)));
 const f=fixture([ok(rows),ok(rows.slice(0,50)),{data:null,error:"offline"}]);
 assert.equal(await read(f),null);
 assert.deepEqual(f.calls.slice(1).map(c=>c.filters.find(v=>v[0]==="in")[2].length),[50,1]);
});
test("abort and rejected reads return no changes",async()=>{
 const controller=new AbortController();
 const f=fixture([()=>{controller.abort();return ok([row("a")]);}]);
 assert.equal(await read(f,[],controller.signal),null);
 assert.equal(f.calls.length,1);
 assert.equal(await read(fixture([()=>{throw Error("offline");}])),null);
});

test("confirmed complete indexes report deleted IDs even when there are no changed payloads",async()=>{
 const f=fixture([{data:[],error:null,count:0}]);let index;
 assert.deepEqual(await readCloudChatChanges(f.client,account,[{id:"deleted",updatedAt:1000}],new AbortController().signal,ids=>{index=ids}),[]);
 assert.deepEqual([...index],[]);
 assert.deepEqual(f.calls[0].filters[0],["select","id,user_id,updated_at",{count:"exact"}]);
});
test("missing exact count or incomplete payload read cannot confirm deletion",async()=>{
 for(const results of [[{data:[],error:null,count:2}],[{data:[],error:null}],[{data:[row("a")],count:1,error:null},{data:null,error:"offline"}]]){
  const f=fixture(results);let called=false;
  await readCloudChatChanges(f.client,account,[],new AbortController().signal,()=>{called=true});
  assert.equal(called,false);
 }
});

const indexed=n=>Array.from({length:n},(_,i)=>row(String(i).padStart(5,"0")));
const version=r=>({id:r.id,updatedAt:2000});
const refresh=(f,local,receive)=>readCloudChatChanges(f.client,account,local,new AbortController().signal,receive);
test("exact indexes at and above 1,000 confirm remote deletion without downloading unchanged messages",async()=>{
 for(const n of [999,1000,1001,2000,2001]){
  const rows=indexed(n), responses=[];
  for(let i=0;i<n;i+=1000)responses.push({...ok(rows.slice(i,i+1000)),count:n-i});
  const f=fixture(responses);
  let ids;
  assert.deepEqual(await refresh(f,[...rows.map(version),version(row("deleted"))],set=>{ids=set}),[]);
  assert.equal(ids.size,n);
  assert.equal(ids.has("deleted"),false);
  assert.equal(f.calls.length,Math.ceil(n/1000));
  for(const [i,call] of f.calls.entries()){
   assert.deepEqual(call.filters.find(v=>v[0]==="order"),["order","id",{ascending:true}]);
   if(i)assert.deepEqual(call.filters.find(v=>v[0]==="gt"),["gt","id",rows[i*1000-1].id]);
  }
 }
});
test("index gaps, overlaps, failed reads or a changing exact count cannot delete local history",async()=>{
 const first={...ok([row("a")]),count:2};
 for(const last of [{error:"offline",data:null},{...ok([]),count:0},{...ok([row("a")]),count:1},
  {...ok([row("b")]),count:2},{...ok([row("b",{user_id:"other"})]),count:1},{...ok([]),count:1}]){
  let called=false;
  assert.equal(await refresh(fixture([first,last]),[],()=>{called=true}),null);
  assert.equal(called,false);
 }
});
test("fetches a changed chat beyond the first index page",async()=>{
 const rows=indexed(1001),last=rows.at(-1);
 const f=fixture([{...ok(rows.slice(0,1000)),count:1001},{...ok([last]),count:1},ok([last])]);
 const result=await refresh(f,rows.slice(0,1000).map(version),()=>{});
 assert.deepEqual(result,[last]);
 assert.deepEqual(f.calls[2].filters.find(v=>v[0]==="in"),["in","id",[last.id]]);
});

test("deferred history loads older rows in batches and cannot confirm a partial batch",async()=>{
 const index=indexed(121),recent=index.slice(0,20).map(r=>({...version(r),cloudVersion:r.updated_at}));
 for(const missing of [true,false]){
  const f=fixture([{...ok(index),count:index.length},ok(index.slice(20,70)),ok(index.slice(70,120)),ok(missing?[]:index.slice(120))]);
  let complete;
  const data=await readCloudChatChanges(f.client,account,recent,new AbortController().signal,ids=>{complete=ids},true);
  assert.equal(complete?.size,missing?undefined:121);
  assert.deepEqual(data,missing?null:index.slice(20));
  assert.equal(f.calls.length,4);
 }
});
