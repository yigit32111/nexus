import test from "node:test";
import assert from "node:assert/strict";
import {planChatWrites,resolveChatWriteVersion,acknowledgeChatDraft,mergeRemoteChatRows} from "../lib/chat/sync-state.ts";
const chat=(id,updatedAt=1,extra={})=>({id,title:id,messages:[],updatedAt,...extra});
const row=(id,updated_at,user_id="owner")=>({id,user_id,title:id,messages:[],updated_at,pinned:false,archived:false,project_id:null});
const decode=(r,gemId)=>chat(r.id,Date.parse(r.updated_at),{gemId,cloudVersion:r.updated_at});
test("write plan includes only eligible dirty chats and binds the account",()=>{
 const a=chat("a",0,{title:"x".repeat(120),cloudVersion:null,projectId:"p"});
 const rows=planChatWrites([a,chat("b",1,{localReason:"conflict"}),chat("c")],new Set(["a","b"]),"owner",1000);
 assert.equal(rows.length,1);assert.equal(rows[0].snapshot,a);assert.equal(rows[0].expected,null);
 assert.deepEqual(rows[0].values,{id:"a",user_id:"owner",title:"x".repeat(100),messages:[],pinned:false,archived:false,project_id:"p",updated_at:new Date(1000).toISOString()});
});
test("acknowledgement preserves edits made after a queued write",()=>{
 const a=chat("a",10,{cloudVersion:"old"}),edited={...a,title:"edited"};
 assert.equal(acknowledgeChatDraft(a,a,"new"),undefined);
 assert.deepEqual(acknowledgeChatDraft(edited,a,"new"),{...edited,cloudVersion:"new"});
 assert.equal(acknowledgeChatDraft(undefined,a,"new"),undefined);
 assert.equal(resolveChatWriteVersion("old",{previous:"old",saved:"new"}),"new");
 assert.equal(resolveChatWriteVersion("other",{previous:"old",saved:"new"}),"other");
});
test("remote refresh cannot overwrite dirty, removed, conflicted or other-account chats",()=>{
 const current=[chat("dirty",1),chat("conflict",1),chat("newer",100000,{gemId:"gem"})];
 const scope={accountId:"owner",dirty:new Set(["dirty"]),removed:new Set(["removed"]),conflicts:new Set(["conflict"])};
 const date=new Date(200000).toISOString();
 const result=mergeRemoteChatRows(current,[row("dirty",date),row("conflict",date),row("removed",date),row("foreign",date,"other"),row("newer",date),row("fresh",new Date(300000).toISOString())],scope,decode);
 assert.deepEqual(result.map(c=>c.id),["fresh","newer","dirty","conflict"]);
 assert.equal(result[1].gemId,"gem");assert.equal(result[2],current[0]);assert.equal(result[3],current[1]);
 assert.equal(mergeRemoteChatRows(current,[row("newer",new Date(1).toISOString())],scope,decode),current);
});

test("history refresh skips decoding unchanged and older message payloads",()=>{
 const current=[chat("same",2000),chat("old",3000)];
 const scope={accountId:"owner",dirty:new Set(),removed:new Set(),conflicts:new Set()};
 let calls=0;
 const result=mergeRemoteChatRows(current,[row("same",new Date(2000).toISOString()),row("old",new Date(1000).toISOString())],scope,(r,g)=>{calls++;return decode(r,g);});
 assert.equal(result,current);assert.equal(calls,0);
 const newer=mergeRemoteChatRows(current,[row("same",new Date(4000).toISOString())],scope,(r,g)=>{calls++;return decode(r,g);});
 assert.equal(calls,1);assert.equal(newer[0].updatedAt,4000);
});
test("malformed remote timestamps and identifiers do not overwrite local chats",()=>{
 const current=[chat("same",2000)];
 const scope={accountId:"owner",dirty:new Set(),removed:new Set(),conflicts:new Set()};
 const invalid=[null,row("",new Date(4000).toISOString()),row("same","invalid"),row("new",""),row("other",42)];
 assert.equal(mergeRemoteChatRows(current,invalid,scope,()=>{throw Error("invalid row must not decode");}),current);
});

test("one invalid local date cannot abort an otherwise valid dirty-write batch",()=>{
 const rows=planChatWrites([chat("a",Infinity),chat("b",1e300),chat("c",500)],new Set(["a","b","c"]),"owner",1000);
 assert.deepEqual(rows.map(row=>row.values.updated_at),[new Date(1000).toISOString(),new Date(1000).toISOString(),new Date(500).toISOString()]);
 assert.deepEqual(rows.map(row=>row.snapshot.id),["a","b","c"]);
});
