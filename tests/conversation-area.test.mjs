import test from "node:test";
import assert from "node:assert/strict";
import {conversationArea,conversationsInArea,chooseAreaChat,persistConversationArea,messageConversationArea} from "../lib/chat/conversation-area.ts";
import {planChatWrites,acknowledgeChatDraft} from "../lib/chat/sync-state.ts";
import {readCloudChat,readStoredChats} from "../lib/chat/browser-storage.ts";
import {recallChats} from "../lib/workspace/intelligence.ts";
const message=(content="test")=>({id:"m",role:"user",content,createdAt:1});
const chat=(id,area,extra={})=>({id,area,title:id,messages:[message(id)],updatedAt:1000,...extra});
test("active selections and history lists never fall back across modes",()=>{
 const c=chat("chat","chat"),w=chat("work","work"),archived=chat("old","work",{archived:true});
 const all=[c,w,archived];
 assert.deepEqual(conversationsInArea(all,"chat").map(x=>x.id),["chat"]);
 assert.deepEqual(conversationsInArea(all,"work").map(x=>x.id),["work","old"]);
 assert.equal(chooseAreaChat(all,"work","chat").id,"work");
 assert.equal(chooseAreaChat(all,"chat","work").id,"chat");
 assert.equal(chooseAreaChat([c],"work"),undefined);
});
test("cloud and browser round trips retain area without changing message text",()=>{
 const w=chat("work","work");const saved=planChatWrites([w],new Set(["work"]),"owner")[0].values;
 assert.equal(saved.messages[0].workspaceArea,"work");
 assert.equal(saved.messages[0].content,"work");
 assert.equal(w.messages[0].workspaceArea,undefined);
 const restored=readCloudChat(saved,x=>x);
 assert.equal(conversationArea(restored),"work");
 const local=readStoredChats({getItem:()=>JSON.stringify([w])},"key",{decode:x=>x,uid:()=>"id"});
 assert.equal(conversationArea(local[0]),"work");
});
test("old unlabelled histories are preserved; explicit moves update the marker",()=>{
 const legacy=chat("old",undefined);
 assert.equal(conversationArea(legacy),"chat");
 assert.equal(conversationArea({...legacy,projectId:"p"}),"work");
 assert.equal(messageConversationArea([{workspaceArea:"invalid"}]),undefined);
 const moved={...legacy,area:"work",messages:persistConversationArea(legacy.messages,"work")};
 assert.equal(conversationArea(moved),"work");
 assert.equal(moved.messages[0].content,legacy.messages[0].content);
 assert.equal(acknowledgeChatDraft(moved,legacy,"v").area,"work");
});
test("optional recalled history never includes the other mode",()=>{
 const rows=[{id:"c",title:"Chat",project_id:null,messages:persistConversationArea([message("biyoloji konusu sohbet")],"chat")},{id:"w",title:"Work",project_id:null,messages:persistConversationArea([message("biyoloji konusu çalışma")],"work")}];
 const chatResult=recallChats(rows,"biyoloji","current",null,"chat");
 const workResult=recallChats(rows,"biyoloji","current",null,"work");
 assert.match(chatResult,/sohbet/);assert.doesNotMatch(chatResult,/çalışma/);
 assert.match(workResult,/çalışma/);assert.doesNotMatch(workResult,/sohbet/);
});
