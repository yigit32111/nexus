import {chatPipelineSource} from "./chat-pipeline-source.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {wireChatMessages} from "../lib/chat/stream-message-state.ts";
import {isVisibleMessage} from "../lib/chat/message-content.ts";
import {standaloneGreeting,isolateGreeting,skipGreetingPlanner,GREETING_INSTRUCTION} from "../lib/core/greeting-context.ts";
const scope={attachments:false,comparison:false,live:false,project:false,gem:false,custom:false,web:false,deep:false,lastUser:true};
test("exact Turkish and English greetings isolate irrelevant conversation context",()=>{
 for(const query of ["Selam","MERHABA!","Günaydın","İyi akşamlar","hello!","Hi"])assert.equal(isolateGreeting(query,scope),true,query);
 for(const query of ["Selam, eski sorun ne oldu?","Merhaba, kodu düzelt","Selamlaşma nasıl yapılır?","Devam","Teşekkür ederim","Nasılsın?","Bu önceki mesajı düzelt"])assert.equal(standaloneGreeting(query),false,query);
 assert.match(GREETING_INSTRUCTION,/Kullanıcı bir konu belirtmedikçe konu uydurma/);
});
test("greeting isolation respects custom instruction, project, Gem, attachments and explicit modes",()=>{
 for(const key of ["attachments","comparison","live","project","gem","custom","web","deep"])assert.equal(isolateGreeting("Selam",{...scope,[key]:true}),false,key);
 assert.equal(isolateGreeting("Selam",{...scope,lastUser:false}),false);
});
test("greeting route preserves model execution and suppresses only irrelevant context",()=>{
 const src=chatPipelineSource();
 assert.match(src,/if\(greeting\)\{messages=\[messages\[lastUserIndex\]\];lastUserIndex=0;\}/);
 assert.match(src,/recallEnabled=!cloudSelected&&!greeting/);
 assert.match(src,/!greeting && !projectId && memoryMode/);
 assert.match(src,/oldHistory=!greeting/);
 assert.match(src,/canResearch=!greeting/);
 assert.match(src,/onReasoning:text=>\{if\(!greeting&&!policy\.review\)emit/);
 assert.match(src,/reasoning: greeting\|\|policy\.review\?"":choice/);
 assert.match(src,/requestProviderCompletion\(\{/);
 const transport=readFileSync(new URL("../lib/chat/provider-request.ts",import.meta.url),"utf8");
 assert.match(transport,/model:route.model.id/);
 assert.match(src,/createCompletionLedger\(/);
 assert.match(readFileSync(new URL("../lib/chat/completion-ledger.ts",import.meta.url),"utf8"),/nexus_gift_pro_reserve/);
});
test("empty cancelled assistant placeholders are hidden and not forwarded",()=>{
 const ui=readFileSync(new URL("../components/MessageList.tsx",import.meta.url),"utf8");
 const page=readFileSync(new URL("../lib/chat/workspace-errors.ts",import.meta.url),"utf8");
 assert.match(ui,/isVisibleMessage\(message,index,streamingMessageId\)/);
 const placeholder={id:"a",role:"assistant",content:" \u200b ",createdAt:2};
 assert.equal(isVisibleMessage(placeholder,2,"a"),true);
 assert.equal(isVisibleMessage(placeholder,2,null),false);
 assert.equal(isVisibleMessage({...placeholder,content:"<think>pending"},2,"b"),false);
 assert.equal(isVisibleMessage({...placeholder,content:"text"},2,null),true);
 assert.match(readFileSync(new URL("../components/MessageRow.tsx",import.meta.url),"utf8"),/thinking && !simpleGreeting/);
 assert.match(readFileSync(new URL("../lib/chat/chat-request.ts",import.meta.url),"utf8"),/messages:wireChatMessages\(outgoing\)/);
 assert.deepEqual(wireChatMessages([{id:"intro",role:"assistant",content:"Welcome",createdAt:0},{id:"u",role:"user",content:"Selam",createdAt:1},{id:"a",role:"assistant",content:" ",createdAt:2}]),[{role:"user",content:"Selam"}]);
 assert.match(page,/messages:c.messages.filter\(m=>m.id!==assistantId\)/);
});

test("greeting permits an occasional relevant fact without reopening unrelated history",()=>{
 assert.match(GREETING_INSTRUCTION,/Bazen selamlaşmanın kendisiyle doğrudan ilgili, güvenilir ve kısa bir bilgi/);
 assert.match(GREETING_INSTRUCTION,/doğal karşılamayı ön planda tut/);
 assert.match(GREETING_INSTRUCTION,/Önceki sorunlar, sohbetler veya varsayılan kişisel bilgiler hakkında soru sorma/);
});

test("colloquial greetings remain exact whole-message matches",()=>{
 for(const q of ["selam aga","Selam, aga!","merhaba abi","Selam kanka","hey bro","hi there","Günaydın dostum"])assert.equal(isolateGreeting(q,scope),true,q);
 for(const q of ["selam aga kodu düzelt","Selam aga, bugün haberler ne?","selam\naga","selam aga şifrem","selam aga devam"])assert.equal(standaloneGreeting(q),false,q);
 for(const key of ["attachments","comparison","live","project","gem","custom","web","deep"])assert.equal(isolateGreeting("selam aga",{...scope,[key]:true}),false,key);
});
test("isolated greetings explicitly skip model planning",()=>{
 const src=chatPipelineSource();
 assert.match(src,/if\(!greeting&&!skipGreetingClassification&&!cachedDecision&&!directMatchDetail&&fallback\.plannerAllowed/);
});

test("greeting classification can be skipped without removing custom or project context",()=>{
 for(const q of ["selam","selam aga","merhaba"]){
  for(const key of ["project","gem","custom","web"]){
   const contextual={...scope,[key]:true};
   assert.equal(isolateGreeting(q,contextual),false,key);
   assert.equal(skipGreetingPlanner(q,contextual),true,key);
  }
  for(const key of ["attachments","comparison","live","deep"])assert.equal(skipGreetingPlanner(q,{...scope,[key]:true}),false,key);
  assert.equal(skipGreetingPlanner(q,{...scope,lastUser:false}),false);
 }
 assert.equal(skipGreetingPlanner("selam, bugünkü haberleri araştır",scope),false);
});
