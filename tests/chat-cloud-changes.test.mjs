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
  for(const name of ["select","eq","order","limit","in","abortSignal"])q[name]=(...args)=>{call.filters.push([name,...args]);return q;};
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
