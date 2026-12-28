import test from "node:test";
import assert from "node:assert/strict";
import {indexChatPreviews,projectChatImages,selectVisibleChats} from "../lib/chat/workspace-projection.ts";
import {recordChatUsage} from "../lib/chat/usage-counters.ts";
import {DEFAULT_PREFS} from "../types/nexus.ts";
const msg=(id,extra={})=>({id,role:"assistant",content:"text",createdAt:1,...extra});
const chat=(id,extra={})=>({id,title:id,area:"chat",messages:[msg("m")],updatedAt:1,...extra});

test("preview projection keeps first scoped preview and does not mutate source",()=>{
 const c=chat("c");
 const previews=[{accountId:"other",chatId:"c",messageId:"m",url:"blob:foreign"},{accountId:"a",chatId:"other",messageId:"m",url:"blob:wrongchat"},{accountId:"a",chatId:"c",messageId:"m",url:"blob:first"},{accountId:"a",chatId:"c",messageId:"m",url:"blob:second"}];
 const index=indexChatPreviews(previews,"a","c");
 assert.equal(index.size,1);
 const projected=projectChatImages(c,index,"a","");
 assert.equal(projected.messages[0].imageUrl,"blob:first");
 assert.equal(c.messages[0].imageUrl,undefined);
 assert.equal(projectChatImages(c,indexChatPreviews(previews,"b","c"),"b","a"),c);
 assert.equal(projectChatImages(null,index,"a","a"),null);
});
test("persisted asset projection requires matching account and assistant role",()=>{
 const asset="12345678-1234-1234-1234-123456789abc";
 const c=chat("c",{messages:[msg("m",{imageAssetId:asset}),msg("u",{role:"user",imageAssetId:asset}),msg("invalid",{imageAssetId:"bad"})]});
 assert.equal(projectChatImages(c,new Map(),"a","b"),c);
 const projected=projectChatImages(c,new Map(),"a","a");
 assert.equal(projected.messages[0].imageUrl,"/api/image/assets/"+asset);
 assert.equal(projected.messages[1],c.messages[1]);
 assert.equal(projected.messages[2],c.messages[2]);
 assert.equal(projectChatImages(projected,new Map(),"a","a"),projected);
});
test("history list preserves Turkish search, area, archive, project and pinned ordering",()=>{
 const all=[chat("recent",{title:"İSTANBUL",projectId:"p",updatedAt:5}),chat("pinned",{title:"İstanbul",projectId:"p",pinned:true}),chat("work",{area:"work",title:"İstanbul",projectId:"p"}),chat("archive",{archived:true,title:"İstanbul",projectId:"p"}),chat("other",{title:"İstanbul",projectId:"q"})];
 assert.deepEqual(selectVisibleChats(all,"chat",false,"istanbul","p").map(({chat})=>chat.id),["pinned","recent"]);
 assert.deepEqual(selectVisibleChats(all,"chat",true,"istanbul","p").map(({chat})=>chat.id),["archive"]);
 assert.deepEqual(selectVisibleChats(all,"work",false,"istanbul","p").map(({chat})=>chat.id),["work"]);
 assert.equal(all[0].id,"recent");
});
test("local usage preserves prior totals and does not mutate input",()=>{
 const p=structuredClone(DEFAULT_PREFS);
 p.usageStats.totalImages=2;
 const first=recordChatUsage(p,"model",3,7,"2026-12-17");
 const second=recordChatUsage(first,"model",2,4,"2026-12-17");
 assert.equal(p.usageStats.totalMessages,0);
 assert.equal(first.usageStats.totalMessages,1);
 assert.equal(second.usageStats.totalMessages,2);
 assert.equal(second.usageStats.totalPromptTokens,5);
 assert.equal(second.usageStats.totalCompletionTokens,11);
 assert.equal(second.usageStats.totalImages,2);
 assert.deepEqual(second.usageStats.byModel.model,{messages:2,tokens:16});
 assert.equal(second.usageStats.daily["2026-12-17"],2);
});

test("sparse preview updates preserve untouched rows and reuse the settled chat",()=>{
 const original=chat("c",{messages:Array.from({length:5000},(_,i)=>msg(String(i)))});
 const index=indexChatPreviews([100,4999].map(i=>({accountId:"a",chatId:"c",messageId:String(i),url:"blob:"+i})),"a","c");
 const projected=projectChatImages(original,index,"a","a");
 assert.equal(projected.messages[100].imageUrl,"blob:100");
 assert.equal(projected.messages[4999].imageUrl,"blob:4999");
 assert.equal(original.messages[100].imageUrl,undefined);
 assert.equal(projected.messages[4998],original.messages[4998]);
 assert.equal(projectChatImages(projected,index,"a","a"),projected);
});
