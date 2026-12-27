import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("message projection is memoized and preview indexing retains account and chat scope",()=>{
 const page=read("app/ChatWorkspace.tsx"), source=read("lib/chat/workspace-projection.ts"), hook=read("lib/chat/use-workspace-projection.ts");
 assert.match(page,/activeChat=useAreaChat\(session,area,areaSelection\)/);
 assert.match(read("lib/chat/use-workspace-access.ts"),/activeChat = useMemo\(/);
 assert.match(source,/preview\.accountId===userId&&preview\.chatId===activeChatId&&!index\.has\(preview\.messageId\)/);
 assert.match(hook,/\[imagePreviews,userId,activeChatId\]/);
 assert.match(source,/const preview=previewByMessage\.get\(m\.id\)/);
 assert.match(source,/return changed\?\{\.\.\.activeChat,messages\}:activeChat/);
 assert.match(hook,/\[activeChat,previewByMessage,userId,imageHistoryAccountId\]/);
 assert.match(page,/useChatDisplay\(activeChat,imagePreviews,userId,imageHistoryAccountId\)/);
 assert.match(page,/activeChat=\{displayChat\}/);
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
