import test from "node:test";
import assert from "node:assert/strict";
import {imageCreationPrompt} from "../lib/chat/tool-intent.ts";
import {functionReply,graphForReply} from "../lib/workspace/function-reply.ts";
import {workFollowUp} from "../lib/workspace/work-delivery.ts";
import {persistConversationArea} from "../lib/chat/conversation-area.ts";
import {planWorkMessage} from "../lib/workspace/work-message.ts";
import {integratedResearchRequest} from "../lib/core/integrated-web-search.ts";

test("explicit function plots keep the exact formula and never use an example graph",()=>{
 for(const [prompt,expected] of [
  ["y=x²+4 fonksiyonunun grafiğini çiz","x^2+4"],
  ["f(x) = x² − 4x + 3 grafiğini çiz","x^2 - 4*x + 3"],
  ["plot f(x)=sin(x)","sin(x)"],["Draw the graph of 2x+1","2*x+1"],
  ["x³ grafiğini göster","x^3"]
 ]){
  assert.equal(imageCreationPrompt(prompt),null,prompt);
  assert.equal(functionReply(prompt),"f(x) = "+expected,prompt);
 }
 for(const q of ["x² grafiğini çizme","Fonksiyon grafiğini çiz","Fonksiyon nedir?",
   "x² grafiğini çiz ve köklerini göster","plot x+","plot x;alert(1)","plot x and y",
   "plot x\nsecond task","plot "+"x+".repeat(160)+"x"])assert.equal(functionReply(q),null,q);
});

test("only the requested plot is restored from the corresponding answer",()=>{
 const question={role:"user",content:"y=x² grafiğini çiz"};
 const answer={role:"assistant",content:"f(x) = x^2"};
 assert.equal(graphForReply(question,answer),"x^2");
 assert.equal(graphForReply(question,{...answer,content:"f(x) = x^3"}),null);
 assert.equal(graphForReply({...question,content:"Fonksiyon nedir?"},answer),null);
 assert.equal(graphForReply(null,answer),null);
});

test("work actions follow successful Work replies even when only the first message carries the area",()=>{
 const request={role:"user",id:"a",content:"Bir Excel dosyası oluştur"};
 const reply={role:"assistant",id:"b",content:"A\tB",completionStatus:"complete"};
 const base={messages:persistConversationArea([{role:"user",content:"start"},request,reply],"work")};
 const action=workFollowUp(base,false);
 assert.equal(action.answer,reply.content);
 assert.equal(action.plan.tool,"files");
 assert.equal(action.plan.format,"xlsx");
 assert.equal(action.plan.steps,undefined);
 assert.equal(workFollowUp(base,true).label,"Edit and export");
 for(const overrides of [{area:"chat"},{gemId:"g"},{projectId:"p"}])
  assert.equal(workFollowUp({...base,...overrides},false),null);
 for(const patch of [{pendingTurn:true},{completionStatus:"interrupted"},{turnNotice:"error"},{modelId:"byok/a"}])
  assert.equal(workFollowUp({area:"work",messages:[request,{...reply,...patch}]},false),null);
 assert.equal(workFollowUp({area:"work",messages:[{...request,content:"Merhaba"},{...reply,content:"Code Lab aç"}]},false),null);
});

test("public research subjects preserve depth while private inputs are rejected by the search boundary",()=>{
 const plan=planWorkMessage("NASA hakkında derin araştırma yap");
 assert.equal(plan.query,"NASA");assert.equal(plan.deep,true);
 assert.equal(planWorkMessage("Araştırma yap").query,"");
 assert.equal(planWorkMessage("Research").query,"");
 for(const q of ["test@example.org","API key 1234567890","my private account"])
  assert.equal(integratedResearchRequest([{role:"user",content:q}],true).query,"");
});
