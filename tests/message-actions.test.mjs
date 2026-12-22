import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {copyMessageText} from "../lib/chat/clipboard.ts";
test("clipboard success follows actual completion and preserves exact text",async()=>{
 let written="";let finish;
 const operation=copyMessageText(" test ",{writeText:text=>{written=text;return new Promise(resolve=>{finish=resolve})}});
 assert.equal(written," test ");finish();assert.equal(await operation,true);
});
test("denied, missing or empty clipboard requests are not reported as success",async()=>{
 assert.equal(await copyMessageText("text",{writeText:async()=>{throw Error("denied")}}),false);
 assert.equal(await copyMessageText("text",undefined),false);
 assert.equal(await copyMessageText(" ",{writeText:async()=>{throw Error("unexpected")}}),false);
});
test("message toolbar exports a single answer and does not offer text regeneration for generated images",()=>{
 const list=readFileSync(new URL("../components/MessageList.tsx",import.meta.url),"utf8");
 assert.match(list,/serializeChatMarkdown\(\[\{\.\.\.message,content:rawContent,reasoning:undefined\}\],language\)/);
 assert.match(list,/isLastAssistant && !message.imageUrl && !message.imageAssetId &&/);
 const page=readFileSync(new URL("../app/ChatWorkspace.tsx",import.meta.url),"utf8");
 assert.match(page,/copyMessageText\(t,navigator.clipboard\).then\(copied=>setNotice\(copied\?/);
});
