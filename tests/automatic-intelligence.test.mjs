import test from "node:test";
import assert from "node:assert/strict";
import {automaticIntelligence,shouldCompressEvidence} from "../lib/core/automatic-intelligence.ts";
const scope={attachments:false,comparison:false,live:false};
const plan=(query,prefs={},extra={})=>automaticIntelligence(query,prefs,{...scope,...extra});
test("research requests opt into automatic discovery without manual switch",()=>{
 const p=plan("LLMGateway özelliklerini araştır ve karşılaştır");
 assert.equal(p.expandResearch,true);assert.equal(p.thinking,"deep");assert.equal(p.multiStep,true);
 assert.equal(plan("Merhaba").expandResearch,false);
 assert.equal(plan("Bu metni özetle").expandResearch,false);
});
test("privacy and explicit web preferences remain authoritative",()=>{
 assert.equal(plan("Benim hesabım hakkında araştır").expandResearch,false);
 assert.equal(plan("a@b.com araştır").publicShort,false);
 assert.equal(plan("LLMGateway araştır",{webAccess:false,webSearch:true}).forceWeb,false);
 assert.equal(plan("Web araması yapma, LLMGateway hakkında bilgi ver",{webSearch:true}).webAllowed,false);
 assert.equal(plan("LLMGateway araştır",{},{attachments:true}).expandResearch,false);
 assert.equal(plan("LLMGateway araştır",{},{comparison:true}).enabled,false);
});
test("manual mode and explicit thinking selection retain control",()=>{
 const p=plan("Kapsamlı analiz",{intelligenceMode:"manual"});
 assert.equal(p.thinking,"balanced");assert.equal(p.multiStep,false);
 assert.equal(plan("Kapsamlı analiz",{thinkingMode:"fast"}).thinking,"fast");
 assert.equal(plan("Merhaba",{webSearch:true}).forceWeb,true);
});
test("automatic cache is conservative and compression is size-aware",()=>{
 assert.equal(plan("Fotosentez nedir?").exactCache,true);
 assert.equal(plan("Güncel fiyat nedir?").exactCache,false);
 assert.equal(plan("Benim adım nedir?").exactCache,false);
 assert.equal(plan("Fotosentez nedir?",{intelligenceMode:"manual"}).exactCache,false);
 assert.equal(shouldCompressEvidence(4300,5,true,false,false),true);
 assert.equal(shouldCompressEvidence(4300,5,true,false,true),false);
 assert.equal(shouldCompressEvidence(1000,2,true,false,false),false);
 assert.equal(shouldCompressEvidence(1000,2,false,true,true),true);
});

test("product comparisons are researched without an explicit research verb",()=>{
 for(const q of ["GPT Claude ve Gemini modellerini karşılaştır","OpenRouter ve LLMGateway API fiyat farkları","DeepSeek ve Qwen model özellikleri hangisi"]){
  assert.equal(plan(q).expandResearch,true,q);
 }
 assert.equal(plan("Fotosentez ve solunumu karşılaştır").expandResearch,false);
 assert.equal(plan("Benim hesabımdaki OpenRouter modellerini karşılaştır").expandResearch,false);
});
test("local transformations avoid unnecessary web access; explicit verification still works",()=>{
 assert.equal(plan("Bugünkü haberler metnini özetle").avoidAutomaticWeb,true);
 assert.equal(plan("Bu metni webde doğrula").avoidAutomaticWeb,false);
 assert.equal(plan("Bu metni internette araştır").expandResearch,true);
});
test("additional Turkish and English no-browsing instructions override forced search",()=>{
 for(const q of ["İnternete bakmadan cevapla","Web kullanmadan açıkla","İnternette araştırma yapma","Don't search the web","Without searching, answer"]){
  assert.equal(plan(q,{webSearch:true}).webAllowed,false,q);
  assert.equal(plan(q,{webSearch:true}).forceWeb,false,q);
 }
});

test("plain photosynthesis question is not forced into research by auto mode",()=>{
 const p=plan("Fotosentez nedir?",{});
 assert.equal(p.forceWeb,false);assert.equal(p.expandResearch,false);
 assert.equal(plan("Fotosentez nedir?",{webSearch:true}).forceWeb,true);
});

test("fresh public queries are discovered without an explicit web instruction",()=>{
 for(const q of ["Bugünkü teknoloji haberleri neler?","İstanbul hava durumu nedir?","En son GPT modeli hangisi?"])assert.equal(plan(q).expandResearch,true,q);
 assert.equal(plan("Bugünkü metni özetle").expandResearch,false);
 assert.equal(plan("İnternete bakmadan bugünkü haberleri açıkla").expandResearch,false);
});

test("standalone stable textbook and arithmetic requests use a local fast plan",()=>{
 for(const q of ["Atom nedir?","Mitoz nedir?","Dativ ne demek?","7 + 5 kaç eder","12 × 9 = ?"]){
  const p=plan(q);
  assert.equal(p.plannerAllowed,false,q);assert.equal(p.thinking,"fast",q);assert.equal(p.avoidAutomaticWeb,true,q);assert.equal(p.expandResearch,false,q);
 }
});
test("fast shortcut does not override deep thinking, explicit research or contextual work",()=>{
 for(const prefs of [{thinkingMode:"deep"},{webSearch:true}]){
  assert.equal(plan("Atom nedir?",prefs).plannerAllowed,true);
 }
 assert.equal(plan("Atom nedir?",{},{contextual:true}).plannerAllowed,true);
 assert.equal(plan("Atom nedir?",{},{attachments:true}).plannerAllowed,true);
 for(const q of ["Atom nedir? Kaynaklarla açıkla","En son GPT modeli nedir?","Mitoz ve mayozu karşılaştır","2 + 3 + 4 kaç eder","Bunu önceki yanıta göre açıkla"]){
  assert.equal(plan(q).plannerAllowed,true,q);
 }
});

test("ordinary conversational replies use the fast plan even with current-chat history",()=>{
 for(const q of ["İyiyim","İyiyim spordan geldim PC açtım","iyiyim spordan gedlim pc açtım","Antrenmandan geldim","I'm good"]){
  const p=plan(q,{}, {contextual:true});
  assert.equal(p.plannerAllowed,false,q);assert.equal(p.thinking,"fast",q);assert.equal(p.avoidAutomaticWeb,true,q);assert.equal(p.exactCache,false,q);
 }
});
test("small-talk shortcut cannot swallow an actual task or override an explicit scope",()=>{
 for(const q of ["İyiyim spordan geldim, nabzım çok yüksek","İyiyim ama önceki kodu düzelt","Spordan geldim, bugün haberler neler?","İyiyim spordan geldim pc açtım, sonra ne yapmalıyım?","İyiyim, şifremi değiştir"]){
  const p=plan(q);
  assert.notEqual(p.thinking,"fast",q);
 }
 for(const prefs of [{webSearch:true},{thinkingMode:"deep"}])assert.equal(plan("İyiyim",prefs).plannerAllowed,true);
 for(const extra of [{attachments:true},{specialContext:true}])assert.equal(plan("İyiyim",{},extra).plannerAllowed,true);
});

test("explicit short public web lookup skips planner without disabling research",()=>{
 const p=plan("Bana webde Fenerbahçe Liverpool maçının sonucunu bul");
 assert.equal(p.plannerAllowed,false);assert.equal(p.expandResearch,true);assert.equal(p.avoidAutomaticWeb,false);assert.equal(p.thinking,"fast");
 assert.equal(plan("Webde Fenerbahçe Liverpool maçının sonucunu bul").plannerAllowed,false);
});
test("direct lookup shortcut preserves complex, contextual and privacy gates",()=>{
 const q="Bana webde Fenerbahçe Liverpool maçının sonucunu bul";
 for(const prefs of [{thinkingMode:"deep"},{webAccess:false}])assert.equal(plan(q,prefs).plannerAllowed,true);
 for(const extra of [{contextual:true},{specialContext:true},{attachments:true}])assert.equal(plan(q,{},extra).plannerAllowed,true);
 assert.equal(plan("Webde iki modelin performansını detaylı karşılaştır ve kaynak bul").plannerAllowed,true);
 assert.equal(plan("Webde benim hesabım hakkında bilgi bul").expandResearch,false);
});

test("basic educational fast paths honor deep mode, contextual tasks and special instructions",()=>{
 for(const q of ["Fotosentez nedir?","Güneş sistemi hakkında bilgi ver","Atom nedir?"]){
  assert.equal(plan(q).plannerAllowed,false,q);
  assert.equal(plan(q,{thinkingMode:"deep"}).plannerAllowed,true,q);
  assert.equal(plan(q,{}, {contextual:true}).plannerAllowed,true,q);
  assert.equal(plan(q,{}, {specialContext:true}).plannerAllowed,true,q);
  assert.equal(plan(q,{}, {attachments:true}).plannerAllowed,true,q);
 }
 assert.equal(plan("Merhaba",{}, {specialContext:true}).plannerAllowed,true);
});

test("colloquial greeting avoids planner and web without overriding explicit modes",()=>{
 for(const q of ["selam aga","merhaba abi","selam, kanka!","hey bro"]){
  const p=plan(q,{}, {contextual:true});assert.equal(p.plannerAllowed,false,q);assert.equal(p.thinking,"fast",q);assert.equal(p.avoidAutomaticWeb,true,q);
  for(const prefs of [{thinkingMode:"deep"},{webSearch:true}])assert.equal(plan(q,prefs).plannerAllowed,true,q);
  for(const extra of [{attachments:true},{specialContext:true}])assert.equal(plan(q,{},extra).plannerAllowed,true,q);
 }
 assert.equal(plan("selam aga kodu düzelt").plannerAllowed,true);
 assert.equal(plan("selam aga bugün haberler neler?").plannerAllowed,true);
});

test("explicit Turkish research requests use automatic discovery without a tool toggle",()=>{
 for(const q of ["İnternette Fenerbahçe hakkında araştırma yap","Webde NASA Mars görevini araştır"]){
  const p=plan(q);assert.equal(p.expandResearch,true,q);assert.equal(p.plannerAllowed,false,q);assert.equal(p.forceWeb,false,q);
  assert.equal(plan(q,{webAccess:false}).expandResearch,false,q);
 }
 assert.equal(plan("İnternette araştırma yapma, bunu açıkla").webAllowed,false);
});
