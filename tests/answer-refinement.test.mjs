import test from "node:test";
import assert from "node:assert/strict";
import {isLocalAnswerRefinement,isContextualContinuation} from "../lib/core/answer-refinement.ts";
import {integratedResearchRequest} from "../lib/core/integrated-web-search.ts";
import {automaticIntelligence} from "../lib/core/automatic-intelligence.ts";
const history=[{role:"user",content:"Fotosentez nedir?"},{role:"assistant",content:"Fotosentez ışık enerjisini kimyasal enerjiye dönüştürür."}];
test("all quick refinement commands bypass web even when manually forced",()=>{
 for(const content of ["Son yanıtını daha kısa ve maddeler halinde özetle.","Son yanıtını daha detaylı, örneklerle ve adım adım genişlet.","Son yanıtını hiç teknik terim bilmeyen birine anlatır gibi sadeleştir.","Daha detaylı anlat.","Adım adım açıkla."]){
  const turns=[...history,{role:"user",content}];
  assert.equal(isLocalAnswerRefinement(turns),true,content);
  assert.equal(integratedResearchRequest(turns,true),null,content);
 }
});
test("real research follow-ups and privacy filters remain active",()=>{
 const content="Fotosentezi adım adım webde araştır.";
 const turns=[...history,{role:"user",content}];
 assert.equal(isLocalAnswerRefinement(turns),false);
 assert.equal(integratedResearchRequest(turns,true).query,content);
 assert.equal(automaticIntelligence(content,{}, {attachments:false,comparison:false,live:false}).expandResearch,true);
 for(const q of ["Adım nedir?","Şifrem nedir?","Adım adım anlat, adım nedir?"]){
  assert.equal(integratedResearchRequest([{role:"user",content:q}],true).query,"");
 }
 assert.equal(isLocalAnswerRefinement([{role:"user",content:"Daha detaylı anlat."}]),false);
});

test("bare continuations retain a real previous exchange, including Turkish and English",()=>{
 for(const content of ["Devam","DEVAM ET!","Kaldığın yerden devam et.","Sıradaki adım","Continue","Go on","Next step"]){
  assert.equal(isContextualContinuation([...history,{role:"user",content}]),true,content);
 }
});
test("new tasks, explicit research, absent history and empty replies are not bare continuations",()=>{
 for(const content of ["Araştırmaya devam et","Devam et ve webde ara","Devam et, yeni resim oluştur","Devam\nBaşka konu","Devam edebilir miyiz?"]){
  assert.equal(isContextualContinuation([...history,{role:"user",content}]),false,content);
 }
 assert.equal(isContextualContinuation([{role:"user",content:"Devam"}]),false);
 assert.equal(isContextualContinuation([{role:"assistant",content:"Intro"},{role:"user",content:"Devam"}]),false);
 assert.equal(isContextualContinuation([history[0],{role:"assistant",content:" "},{role:"user",content:"Devam"}]),false);
});
