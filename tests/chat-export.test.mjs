import test from "node:test";
import assert from "node:assert/strict";
import pkg from "../package.json" with {type:"json"};
import {backupFilename,serializeChatMarkdown,serializeAccountBackup} from "../lib/chat/chat-export.ts";
test("Markdown export preserves conversation order and sanitized source references",()=>{
 const messages=[{role:"user",content:"Merhaba [1]"},{role:"assistant",content:"Yanıt [1].",webSources:[{title:"Kaynak",url:"https://example.com/a"},{title:"Geçersiz",url:"javascript:void(0)"}]}];
 const output=serializeChatMarkdown(messages);
 assert.equal(output,"## Sen\n\nMerhaba [1]\n\n---\n\n## NEXUS\n\nYanıt.\n\n### Web kaynakları\n[1] Kaynak — https://example.com/a");
 assert.equal(messages[1].content,"Yanıt [1].");
});
test("backup uses current release metadata and retains account association",()=>{
 const chats=[{id:"a",messages:[]}],prefs={theme:"dark"};
 assert.equal(backupFilename,`nexus-${pkg.version}-yedek.json`);
 assert.deepEqual(JSON.parse(serializeAccountBackup("owner",chats,prefs)),{app:"NEXUS AI",version:pkg.version,accountId:"owner",chats,prefs});
});

test("export resolves explicit citations to retrieved links without exposing reasoning or mutating the answer",()=>{
 const message={role:"assistant",content:"İddia [web 1]. Eksik [web 9].",reasoning:"PRIVATE_REASONING",webSources:[{title:"Rapor",url:"https://example.com/report"}]};
 const output=serializeChatMarkdown([message]);
 assert.match(output,/\[Kaynak 1\]\(https:\/\/example\.com\/report\)/);
 assert.match(output,/kaynak eşleşmedi/);assert.doesNotMatch(output,/PRIVATE_REASONING/);
 assert.equal(message.content,"İddia [web 1]. Eksik [web 9].");
});

test("backup excludes sync state and sensitive preferences while preserving appearance and content",()=>{
 const prefs={theme:"light",appearance:{accent:"ocean",density:"compact",motion:"system"},
  model:"model",chatSpendingPreference:"account",systemPrompt:"private",memoryItems:[{text:"private"}]};
 const messages=[{id:"turn",role:"assistant",content:"Response",pendingTurn:true,serverTurnId:"turn"}];
 const chats=[{id:"a",cloudVersion:"stale",localReason:"conflict",pendingImport:true,messages}];
 const backup=JSON.parse(serializeAccountBackup("owner",chats,prefs));
 assert.deepEqual(backup.prefs,{theme:"light",appearance:prefs.appearance});
 assert.deepEqual(backup.chats,[{id:"a",messages:[{id:"turn",role:"assistant",content:"Response"}]}]);
 assert.equal(chats[0].messages[0].pendingTurn,true);
});

test("English Markdown localizes headings and reference labels without translating the original content",()=>{
 const messages=[
  {role:"user",content:"Oran?"},
  {role:"assistant",content:"%5 [web 1]. [web 9]. `[web 1]`",webSources:[{title:"Rapor",url:"https://example.org/r"}]},
 ];
 const exported=serializeChatMarkdown(messages,"en");
 assert.equal(exported,"## You\n\nOran?\n\n---\n\n## NEXUS\n\n%5 [Source 1](https://example.org/r). (unresolved source). `[web 1]`\n\n### Web sources\n[1] Rapor — https://example.org/r");
 assert.match(serializeChatMarkdown(messages),/Kaynak 1/);
});
