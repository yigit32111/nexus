import test from "node:test";
import assert from "node:assert/strict";
import {isLocalAnswerRefinement} from "../lib/core/answer-refinement.ts";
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
