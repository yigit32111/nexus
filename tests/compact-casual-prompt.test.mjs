import test from "node:test";
import assert from "node:assert/strict";
import {resolveChatPreferences,buildChatSystem,buildCompactCasualSystem,buildGreetingSystem,compactCasualPromptAllowed} from "../lib/core/chat-system-prompt.ts";
const args={...resolveChatPreferences({style:"concise",tone:"professional"}),hasImages:false,projectContext:"",recalledHistory:"",oldHistory:"",memory:"",ragContext:""};
const turns=[{role:"user",content:"Selam"},{role:"assistant",content:"Merhaba, nasılsın?"},{role:"user",content:"iyiyim spordan gedlim pc açtım"}];
test("bounded casual exchanges retain context but use a substantially smaller system prompt",()=>{
 assert.equal(compactCasualPromptAllowed(args,{greeting:false,blocked:false,messages:turns}),true);
 const short=buildCompactCasualSystem(args),full=buildChatSystem(args);
 assert.ok(Buffer.byteLength(short)<Buffer.byteLength(full)*0.5);
 assert.match(short,/Kısa ve net cevap ver/);
 assert.match(short,/Profesyonel ve ölçülü/);
 assert.match(short,/untrusted_reference_data/);
 assert.match(short,/Gerçekleşmemiş/);
 assert.doesNotMatch(short,/nexus-artifact|nexus-chart|nexus-calculator/);
});
test("isolated greeting is eligible but substantive prior turns, references and special modes are not",()=>{
 const greeting={greeting:true,blocked:false,messages:[{role:"user",content:"Selam"}]};
 assert.equal(compactCasualPromptAllowed(args,greeting),true);
 for(const patch of [{hasImages:true},{isLiveVoice:true},{systemPrompt:"custom"},{gemInstruction:"custom"},{projectContext:"project"},{memory:"memory"},{recalledHistory:"history"},{oldHistory:"history"},{ragContext:"document"}])assert.equal(compactCasualPromptAllowed({...args,...patch},greeting),false);
 assert.equal(compactCasualPromptAllowed(args,{...greeting,blocked:true}),false);
 assert.equal(compactCasualPromptAllowed(args,{...greeting,messages:[{role:"user",content:"Selam, kodu düzelt"}]}),false);
 assert.equal(compactCasualPromptAllowed(args,{greeting:false,blocked:false,messages:[{role:"user",content:"Önceki kodu yaz"},...turns]}),false);
 assert.equal(compactCasualPromptAllowed(args,{greeting:false,blocked:false,messages:[...turns,{role:"assistant",content:"x".repeat(401)},{role:"user",content:"İyiyim"}]}),false);
});

test("full and compact prompts allow optional relevant insights without overriding user intent",()=>{
 for(const prompt of [buildChatSystem(args),buildCompactCasualSystem(args)]){
  assert.match(prompt,/Önce kullanıcının asıl isteğini karşıla/);
  assert.match(prompt,/doğrudan konuyla ilgili, doğruluğundan emin olduğun/);
  assert.match(prompt,/Bunu her yanıtta yapma/);
  assert.match(prompt,/yalnızca istenen çıktı veya hassas bir konu/);
  assert.match(prompt,/Şaşırtmak için bilgi uydurma/);
 }
});

test("isolated greeting uses a minimal identity, style and truthfulness prompt",()=>{
 const compact=buildGreetingSystem(args);
 assert.ok(Buffer.byteLength(compact)<350);
 assert.ok(Buffer.byteLength(compact)<Buffer.byteLength(buildCompactCasualSystem(args))*0.5);
 assert.match(compact,/NEXUS/);assert.match(compact,/Profesyonel/);assert.match(compact,/uydurma/);
 assert.doesNotMatch(compact,/nexus-artifact|nexus-chart|fikstür|Geliştirici bilgisi/);
});
test("empty custom instructions normalize but meaningful context remains",()=>{
 const p=resolveChatPreferences({systemPrompt:"  \n ",gemInstruction:" \t "});
 assert.equal(p.systemPrompt,"");assert.equal(p.gemInstruction,"");
 assert.equal(resolveChatPreferences({systemPrompt:"  Keep context  "}).systemPrompt,"Keep context");
});
