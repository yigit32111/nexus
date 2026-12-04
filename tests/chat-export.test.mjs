import test from "node:test";
import assert from "node:assert/strict";
import {serializeChatMarkdown,serializeAccountBackup} from "../lib/chat/chat-export.ts";
test("Markdown export preserves conversation order and sanitized source references",()=>{
 const messages=[{role:"user",content:"Merhaba [1]"},{role:"assistant",content:"Yanıt [1].",webSources:[{title:"Kaynak",url:"https://example.com/a"},{title:"Geçersiz",url:"javascript:void(0)"}]}];
 const output=serializeChatMarkdown(messages);
 assert.equal(output,"## Sen\n\nMerhaba [1]\n\n---\n\n## NEXUS\n\nYanıt.\n\n### Web kaynakları\n[1] Kaynak — https://example.com/a");
 assert.equal(messages[1].content,"Yanıt [1].");
});
test("account backup retains existing schema, version and account association",()=>{
 const chats=[{id:"a",messages:[]}],prefs={theme:"dark"};
 assert.deepEqual(JSON.parse(serializeAccountBackup("owner",chats,prefs)),{app:"NEXUS AI",version:"6.5.0",accountId:"owner",chats,prefs});
});
