import test from "node:test";
import assert from "node:assert/strict";
import {serializeChatCache,readStoredChats,restoreChatCache,chatStorageKey} from "../lib/chat/browser-storage.ts";
import {planChatWrites} from "../lib/chat/sync-state.ts";
import {recoverMissingEdits} from "../lib/chat/history-deletion.ts";

const version=new Date(1000).toISOString();
const local={id:"c",title:"Edited",updatedAt:2000,cloudVersion:version,messages:[{id:"m",role:"user",content:"offline"}]};
const remote={...local,updatedAt:1000,title:"Old",messages:[{...local.messages[0],content:"old"}]};
function restore(chat,cloud=[],dirty=false,session=[],complete=true){
 const key=chatStorageKey("a");
 const data=serializeChatCache([chat],dirty?new Map([[chat.id,chat]]):new Map());
 const storage={getItem:k=>k===key?data:null};
 const pending=new Set();
 const options={decode:x=>x,uid:()=>"copy",pending};
 assert.deepEqual(readStoredChats(storage,chatStorageKey("b"),options),[]);
 const cache=readStoredChats(storage,key,options);
 return restoreChatCache(cache,session,pending,cloud,complete,new Map(),options.uid);
}
test("new tab keeps unsynced inserts and edits with the original write precondition",()=>{
 for(const chat of [local,{...local,cloudVersion:undefined}]){
  const {rows,drafts}=restore(chat,chat.cloudVersion?[remote]:[],true);
  assert.equal(rows.get("c").messages[0].content,"offline");
  const writes=planChatWrites([...rows.values()],new Set(drafts.keys()),"a");
  assert.equal(writes.length,1);
  assert.equal(writes[0].expected,chat.cloudVersion);
 }
});
test("a clean cache respects deletion while unsaved changes survive under a new local identity",()=>{
 assert.equal(restore(remote).rows.size,0);
 for(const chat of [local,{...local,localReason:"conflict"}]){
  const {rows,drafts}=restore(chat,[],!chat.localReason);
  assert.equal(rows.has("c"),false);
  assert.equal(rows.get("copy").localReason,"recovered");
  assert.equal(rows.get("copy").cloudVersion,undefined);
  assert.equal(drafts.size,0);
 }
});
test("new remote revision does not overwrite pending text or get overwritten by it",()=>{
 const changed={...remote,cloudVersion:new Date(3000).toISOString(),updatedAt:3000};
 const {rows,drafts}=restore(local,[changed],true);
 assert.equal(rows.get("c").title,"Old");
 assert.equal(rows.get("copy").messages[0].content,"offline");
 assert.equal(drafts.size,0);
 assert.equal(restore(local,[{...local,cloudVersion:changed.cloudVersion}],true).rows.size,1);
});
test("legacy unacknowledged cache is rescued locally, never silently uploaded",()=>{
 for(const chat of [local,{...local,cloudVersion:undefined}]){
  const {rows,drafts}=restore(chat,chat.cloudVersion?[remote]:[]);
  assert.ok([...rows.values()].some(c=>c.localReason==="recovered"&&c.messages[0].content==="offline"));
  assert.equal(drafts.size,0);
 }
});
test("partial reads, imports, same-tab drafts and server checkpoints survive recovery",()=>{
 assert.equal(restore(remote,[],false,[],false).rows.get("c").title,"Old");
 assert.equal(restore({...local,cloudVersion:undefined,pendingImport:true}).drafts.size,1);
 assert.equal(restore(remote,[remote],false,[local]).drafts.get("c").title,"Edited");
 const turn={id:"a",serverTurnId:"a",role:"assistant",content:"",pendingTurn:true};
 const chat={...local,messages:[turn]};
 const accepted={...chat,messages:[{...turn,pendingTurn:false,content:"done"}]};
 assert.equal(restore(chat,[accepted],true).rows.get("c").messages[0].content,"done");
});
test("background refresh preserves unsaved edits but honors clean remote deletions",()=>{
 const missing=new Set(["c"]);
 assert.deepEqual(recoverMissingEdits([remote],missing,new Set(),()=>"copy"),[]);
 const [copy]=recoverMissingEdits([local],missing,new Set(["c"]),()=>"copy");
 assert.equal(copy.id,"copy");
 assert.equal(copy.messages[0].content,"offline");
 assert.equal(copy.localReason,"recovered");
});
