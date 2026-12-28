import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {indexChatPreviews,projectChatImages,selectVisibleChats} from "../lib/chat/workspace-projection.ts";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("previews stay scoped to the selected account and chat without mutating history",()=>{
 const msg={id:"m",role:"assistant",content:"image"};
 const other={id:"n",role:"user",content:"prompt"};
 const chat={id:"c",messages:[other,msg]};
 const previews=[
  {accountId:"another",chatId:"c",messageId:"m",url:"wrong-account"},
  {accountId:"a",chatId:"another",messageId:"m",url:"wrong-chat"},
  {accountId:"a",chatId:"c",messageId:"m",url:"first"},
  {accountId:"a",chatId:"c",messageId:"m",url:"duplicate"},
 ];
 const index=indexChatPreviews(previews,"a","c");
 const projected=projectChatImages(chat,index,"a","a");
 assert.equal(projected.messages[1].imageUrl,"first");
 assert.equal(msg.imageUrl,undefined);
 assert.equal(projected.messages[0],other);
 assert.equal(projectChatImages(projected,index,"a","a"),projected);
 for(const [account,id] of [["b","c"],["a","d"],["a",undefined]]){
  const empty=indexChatPreviews(previews,account,id);
  assert.equal(empty.size,0);
  assert.equal(projectChatImages(chat,empty,account,account),chat);
 }
});
test("switching areas filters the same history immediately",()=>{
 const chats=[{id:"c",area:"chat"},{id:"w",area:"work"},{id:"legacy",projectId:"p"}];
 const visible=area=>selectVisibleChats(chats,area,false,"","").map(row=>row.chat.id);
 assert.deepEqual(visible("chat"),["c"]);
 assert.deepEqual(visible("work"),["w","legacy"]);
});
test("citation presentation changes with messages and streaming state, not unrelated input",()=>{
 const list=read("components/MessageList.tsx"),source=read("components/MessageRow.tsx");
 assert.match(list,/const visibleMessages=useMemo\(/);
 assert.match(list,/\[messages,streamingMessageId\]/);
 assert.match(list,/<MessageRow key=\{message.id\} message=\{message\}/);
 assert.match(list,/isStreaming=\{streamingMessageId===message.id\}/);
 assert.match(source,/MessageRow=memo\(function MessageRow/);
 assert.match(source,/const presentation=useMemo\(\(\)=>\{/);
 assert.match(source,/\[message,isStreaming,language\]/);
 assert.match(source,/=presentation;/);
 assert.equal((source.match(/sanitizeWebSources\(message\.webSources\)/g)||[]).length,1);
 assert.match(source,/!isStreaming&&message\.role==="assistant"&&sourceRows\.length\?auditWebCitations/);
});
