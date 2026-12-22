import test from "node:test";
import assert from "node:assert/strict";
import {decodeChatBackup,mergeChatBackup,chatStorageKey,draftStorageKey,readStoredChats,storeChatDrafts,readCloudChat} from "../lib/chat/browser-storage.ts";
function memoryStorage(){
 const entries=new Map();
 return {getItem:key=>entries.get(key)??null,setItem:(key,value)=>entries.set(key,value),removeItem:key=>entries.delete(key)};
}
const options={decode:value=>Array.isArray(value)?value:[],uid:()=>"generated",now:()=>100};
test("existing storage keys and per-account drafts remain compatible",()=>{
 const storage=memoryStorage(),chat={id:"a",title:"title",messages:[],updatedAt:10,cloudVersion:null};
 assert.equal(chatStorageKey("a"),"nexus_chats_v3_a");
 assert.equal(draftStorageKey("a"),"nexus_chats_v3_a_drafts");
 assert.equal(storeChatDrafts(storage,"a",new Map([["a",chat]])),true);
 assert.equal(readStoredChats(storage,draftStorageKey("a"),options)[0].cloudVersion,null);
 assert.deepEqual(readStoredChats(storage,draftStorageKey("b"),options),[]);
 assert.equal(storeChatDrafts(storage,"a",new Map()),true);
 assert.deepEqual(readStoredChats(storage,draftStorageKey("a"),options),[]);
});
test("bad storage and denied quota fail without claiming success",()=>{
 const storage=memoryStorage();storage.setItem("bad","not-json");
 assert.deepEqual(readStoredChats(storage,"bad",options),[]);
 storage.setItem("bad","{}");assert.deepEqual(readStoredChats(storage,"bad",options),[]);
 const denied={getItem(){throw Error("denied")},setItem(){throw Error("quota")},removeItem(){throw Error("denied")}};
 assert.deepEqual(readStoredChats(denied,"bad",options),[]);
 assert.equal(storeChatDrafts(denied,"a",new Map()),false);
 assert.equal(storeChatDrafts(denied,"a",new Map([["a",{id:"a"}]])),false);
});
test("legacy local and cloud row decoding preserve metadata and use the injected message decoder",()=>{
 const storage=memoryStorage();
 storage.setItem("old",JSON.stringify([{title:"",messages:"invalid",localReason:"recovered",gemId:"g",projectId:"p"},null]));
 const [local]=readStoredChats(storage,"old",options);
 assert.equal(local.id,"generated");assert.equal(local.title,"Yeni sohbet");assert.equal(local.updatedAt,100);
 assert.equal(local.localReason,"recovered");assert.equal(local.gemId,"g");assert.equal(local.projectId,"p");assert.deepEqual(local.messages,[]);
 const remote=readCloudChat({id:"r",user_id:"owner",title:null,messages:"invalid",updated_at:null,pinned:true,archived:false,project_id:"p"},options.decode,"g");
 assert.equal(local.area,"work");
 assert.deepEqual(remote,{id:"r",title:"Yeni sohbet",messages:[],area:"work",updatedAt:0,cloudVersion:null,pinned:true,archived:false,gemId:"g",projectId:"p"});
});

test("unserializable local timestamps recover without dropping the chat contents",()=>{
 const storage=memoryStorage();
 storage.setItem("old",JSON.stringify(["Infinity","1e300",{},true,"bad",0,55,"70"].map((updatedAt,i)=>({id:String(i),title:"Saved",messages:[{role:"user",content:"draft"}],updatedAt}))));
 const chats=readStoredChats(storage,"old",options);
 assert.deepEqual(chats.map(c=>c.updatedAt),[100,100,100,100,100,100,55,70]);
 assert.equal(chats.length,8);
 assert.ok(chats.every(c=>c.messages[0].content==="draft"));
});

test("backup import rejects malformed or ambiguous records before they can break search",()=>{
 const message={id:"m",role:"user",content:"notlar",createdAt:1};
 const chat={id:"c",title:"ders",messages:[message],updatedAt:5};
 for(const invalid of [
   null, {title:"missing messages"}, {...chat, title:1}, {...chat, messages:null},
   {...chat, messages:[{id:"missing",role:"user"}]}, {...chat,messages:[message,message]},
   {...chat, messages:[{...message,role:"system"}]},
 ]){
   assert.throws(()=>decodeChatBackup({chats:[{...chat,id:"valid"},invalid]},"a",options));
 }
 assert.throws(()=>decodeChatBackup({chats:[chat,chat]},"a",options));
 assert.deepEqual(decodeChatBackup({accountId:"b",chats:[chat]},"a",options),{error:"account"});
 assert.deepEqual(decodeChatBackup({chats:[chat]},"a",options).chats[0].messages,[message]);
});

test("backup import preserves current edits, skips removed IDs and is repeatable",()=>{
 const existing={id:"a",title:"Edited",messages:[],updatedAt:10};
 const backup={accountId:"owner",chats:["a","b","c"].map(id=>({id,title:"Old",messages:[],updatedAt:1}))};
 const {chats}=decodeChatBackup(backup,"owner",options);
 const removed=new Set(["b"]);
 const merged=mergeChatBackup([existing],chats,removed);
 assert.deepEqual(merged.map(c=>c.id),["c","a"]);
 assert.equal(merged[1],existing);
 assert.equal(mergeChatBackup(merged,chats,removed),merged);
});

test("old cloud revisions and pending turns import as new, retryable inserts without restoring permissions",async()=>{
 const {planChatWrites}=await import("../lib/chat/sync-state.ts");
 const source={id:"c",title:"saved",cloudVersion:"obsolete",localReason:"conflict",messages:[
  {id:"m",role:"assistant",pendingTurn:true,serverTurnId:"m",content:"<think>redacted</think>Hello",reasoning:"redacted"}
 ]};
 const {chats,appearance}=decodeChatBackup({chats:[source],prefs:{theme:"light",model:"old",chatSpendingPreference:"account",webAccess:true}},"owner",options);
 assert.deepEqual(appearance,{theme:"light"});
 const storage=memoryStorage();
 storage.setItem("cache",JSON.stringify(chats));
 const [restored]=readStoredChats(storage,"cache",options);
 assert.equal(restored.pendingImport,true);
 const [write]=planChatWrites([restored],new Set(["c"]),"owner");
 assert.equal(write.expected,undefined);
 assert.equal(write.values.user_id,"owner");
 assert.deepEqual(write.values.messages,[{id:"m",role:"assistant",content:"Hello",workspaceArea:"chat"}]);
 assert.equal(source.messages[0].pendingTurn,true);
});
