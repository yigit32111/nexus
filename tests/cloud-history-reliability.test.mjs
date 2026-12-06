import test from "node:test";
import assert from "node:assert/strict";
import {readCloudChatHistory} from "../lib/chat/cloud-history.ts";

const account="account-a";
const page=Array.from({length:100},(_,i)=>({id:String(i+1).padStart(4,"0"),user_id:account,updated_at:null}));
const row=(id,user_id=account)=>({id,user_id,updated_at:null});
function clientWith(pages){
 const cursors=[];
 let requests=0;
 const client={from(table){
  assert.equal(table,"nexus_chats");
  const q={select(){return q},eq(key,value){assert.equal(key,"user_id");assert.equal(value,account);return q},
   order(key,options){assert.equal(key,"id");assert.equal(options.ascending,true);return q},
   limit(n){assert.equal(n,100);return q},abortSignal(){return q},
   gt(key,value){assert.equal(key,"id");cursors.push(value);return q},
   then(resolve,reject){
    const item=pages[requests++];
    return Promise.resolve().then(()=>typeof item==="function"?item():item).then(resolve,reject);
   }};
  return q;
 }};
 return {client,cursors,requests:()=>requests};
}
const ok=data=>({data,error:null});
const read=(fixture,signal=new AbortController().signal)=>readCloudChatHistory(fixture.client,account,signal);

test("ordered full and final pages are complete",async()=>{
 const fixture=clientWith([ok(page),ok([row("0101")])]);
 assert.deepEqual(await read(fixture),{data:[...page,row("0101")],complete:true});
 assert.deepEqual(fixture.cursors,["0100"]);
});
test("an empty history is a confirmed complete result",async()=>{
 assert.deepEqual(await read(clientWith([ok([])])),{data:[],complete:true});
});
test("a rejected second request retains the first page",async()=>{
 const fixture=clientWith([ok(page),()=>{throw new Error("network");}]);
 assert.deepEqual(await read(fixture),{data:page,complete:false});
});
test("an ordinary database error also retains earlier results",async()=>{
 assert.deepEqual(await read(clientWith([ok(page),{data:null,error:"offline"}])),{data:page,complete:false});
});
test("foreign or malformed rows do not certify an incomplete history",async()=>{
 for(const invalid of [[row("0101"),row("0102","account-b")],[row("0101"),null],[row("")],{id:"0101"}]){
  const fixture=clientWith([ok(page),ok(invalid)]);
  assert.deepEqual(await read(fixture),{data:page,complete:false});
 }
});
test("duplicate and backward pages never overwrite confirmed records",async()=>{
 for(const invalid of [[{...page[99],title:"stale"}],[row("0099")],[row("0102"),row("0101")]]){
  const fixture=clientWith([ok(page),ok(invalid)]);
  assert.deepEqual(await read(fixture),{data:page,complete:false});
  assert.equal(fixture.requests(),2);
 }
});
test("oversized pages cannot be mistaken for a normal response",async()=>{
 assert.deepEqual(await read(clientWith([ok([...page,row("0101")])])),{data:[],complete:false});
});
test("abort discards an unconfirmed final page and stops reading",async()=>{
 const controller=new AbortController();
 const fixture=clientWith([ok(page),()=>{controller.abort();return ok([row("0101")]);}]);
 assert.deepEqual(await read(fixture,controller.signal),{data:page,complete:false});
 assert.equal(fixture.requests(),2);
});

test("invalid cloud timestamps cannot certify a complete history or replace confirmed pages",async()=>{
 for(const updated_at of [undefined,"", "not-a-date",42]){
  const fixture=clientWith([ok(page),ok([{...row("0101"),updated_at}])]);
  assert.deepEqual(await read(fixture),{data:page,complete:false});
 }
 const valid={...row("0101"),updated_at:"2026-12-05T12:00:00Z"};
 assert.deepEqual(await read(clientWith([ok(page),ok([valid])])),{data:[...page,valid],complete:true});
});
