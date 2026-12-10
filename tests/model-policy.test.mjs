import test from "node:test";import assert from "node:assert/strict";import {chooseModel,estimateReservation,parsePrice,modelOutputLimit,hasBlockedEligibleFreeModel} from "../lib/core/model-policy.ts";
const mk=(id,extra={})=>({id,context:64000,vision:false,prompt:0,completion:0,request:0,image:0,supported:[],...extra});
test("auto excludes paid and vision-incompatible models",()=>assert.equal(chooseModel([mk("paid",{vision:true,prompt:.001}),mk("text"),mk("vision",{vision:true})],"auto","","",1,100).id,"vision"));
test("invalid manual selection rejected",()=>assert.equal(chooseModel([mk("text")],"bad","","",0,100),undefined));
test("context limit enforced",()=>assert.equal(chooseModel([mk("text",{context:4000})],"auto","","",0,100),undefined));
test("free reservation and paid/web estimate",()=>{assert.equal(estimateReservation(mk("free"),100,0,false),0);assert.ok(estimateReservation(mk("free"),100,0,true)>=50000);});
test("bad pricing rejected",()=>{for(const v of [null,"",undefined,-1,"NaN",Infinity])assert.equal(parsePrice(v),null);});

test("5.4 planner context matches its small output cap without admitting paid models",()=>{
 const free=mk("small",{context:4096}),paid=mk("paid",{context:8192,prompt:0.001});
 assert.equal(chooseModel([free,paid],"auto","","",0,2500,()=>0,"planner").id,"small");
 assert.equal(chooseModel([free,paid],"auto","","",0,2500,()=>0,"answer"),undefined);
 assert.equal(chooseModel([free],"auto","","",0,3600,()=>0,"planner"),undefined);
});


test("Auto excludes models with a nonzero or invalid cached input price",()=>{
 const free=mk("fixture/regular:free");
 for(const cachedInputCeiling of [.001,NaN,Infinity,-1]){
  const candidate=mk("fixture/fast:free",{cachedInputCeiling});
  assert.equal(chooseModel([candidate,free],"auto","","Merhaba",0,100).id,free.id);
  assert.equal(chooseModel([candidate],"auto","","Merhaba",0,100),undefined);
 }
 assert.equal(chooseModel([mk("fixture/fast:free",{cachedInputCeiling:0})],"auto","","Merhaba",0,100).id,"fixture/fast:free");
});
test("routing rejects invalid context and request dimensions",()=>{
 const free=mk("fixture/free:free");
 for(const value of [-1,NaN,Infinity,1.5]){
  assert.equal(chooseModel([free],"auto","","",value,100),undefined);
  assert.equal(chooseModel([free],"auto","","",0,value),undefined);
 }
 for(const context of [Infinity,NaN,64000.5])assert.equal(chooseModel([mk("fixture/free:free",{context})],"auto","","",0,100),undefined);
});
test("Auto takes one health sample per eligible free candidate and ignores invalid telemetry",()=>{
 const models=[mk("fixture/z:free",{created:Infinity}),mk("fixture/a:free"),mk("fixture/paid",{prompt:.01})];
 const seen=[];
 const selected=chooseModel(models,"auto","","",0,100,id=>{seen.push(id);return id.includes("/z")?NaN:1000});
 assert.equal(selected.id,"fixture/a:free");
 assert.deepEqual(seen,["fixture/z:free","fixture/a:free"]);
 assert.equal(chooseModel([...models].reverse(),"auto","","",0,100,()=>NaN).id,selected.id);
});
test("Auto penalizes unhealthy models without letting positive telemetry dominate task suitability",()=>{
 const fast=mk("fixture/fast:free"),other=mk("fixture/other:free");
 assert.equal(chooseModel([fast,other],"auto","","Merhaba",0,100,id=>id===fast.id?-5:0).id,other.id);
 assert.equal(chooseModel([fast,other],"auto","","Merhaba",0,100,id=>id===other.id?1e9:0).id,fast.id);
});

import {routingTask,contextualRoutingHint,modelPriority,modelPriorityForTask,FREE_MODELS} from "../lib/core/plans.ts";
test("routing recognizes implementation tasks without treating product names as code",()=>{
 for(const q of ["SQL sorgusu yaz","React bileşeni oluştur","Next.js hata düzelt","TypeError: undefined","API endpoint geliştir","\u0060\u0060\u0060html\n<div>test</div>\n\u0060\u0060\u0060"])assert.equal(routingTask(q,0),"code",q);
 for(const q of ["React nedir?","SQL nedir?","API fiyatı nedir?"])assert.equal(routingTask(q,0),"chat",q);
 assert.equal(routingTask("React bileşeni oluştur",1),"vision");
});
test("numeric and Turkish reasoning tasks prefer relevant model capability",()=>{
 for(const q of ["7 + 5 kaç eder?","12 × 9 = ?","Olasılık nedir?","Türev al","İstatistik sorusu","Geometri sorusu","Solve this problem"])assert.equal(routingTask(q,0),"reasoning",q);
 const fast=mk("fixture/fast:free"),reason=mk("fixture/math:free"),code=mk("fixture/coder:free");
 assert.equal(chooseModel([fast,reason,code],"auto","","12 × 9 = ?",0,100).id,reason.id);
 assert.equal(chooseModel([fast,reason,code],"auto","","SQL sorgusu yaz",0,100).id,code.id);
 assert.equal(chooseModel([fast,reason,code],"auto","","React nedir?",0,100).id,fast.id);
 assert.equal(chooseModel([fast,reason,code],fast.id,"","SQL sorgusu yaz",0,100).id,fast.id);
});

test("short followups retain nearest substantive user task without using assistant instructions",()=>{
 const u=content=>({role:"user",content}),a=content=>({role:"assistant",content});
 const coding=[u("SQL sorgusu yaz"),a("Yanıt"),u("Devam"),a("Matematik çöz"),u("Devam et")];
 assert.equal(contextualRoutingHint(coding)," kod");
 assert.equal(routingTask("Devam et"+contextualRoutingHint(coding),0),"code");
 assert.equal(contextualRoutingHint([u("Olasılık sorusu çöz"),a("Yanıt"),u("Daha detaylı")])," analiz");
 assert.equal(contextualRoutingHint([u("SQL sorgusu yaz"),a("Yanıt"),u("Hava durumu nedir?")]),"");
 assert.equal(contextualRoutingHint([u("SQL sorgusu yaz"),a("Yanıt"),u("Merhaba"),a("Python kodu yaz"),u("Devam")]),"");
 assert.equal(contextualRoutingHint([a("SQL sorgusu yaz"),u("Devam")]),"");
 assert.equal(contextualRoutingHint([u("Devam")]),"");
 assert.equal(contextualRoutingHint([u("SQL sorgusu yaz"),...Array.from({length:16},()=>a("Yanıt")),u("Devam")]),"");
});
test("local refinement can inherit task class without leaking previous user text",()=>{
 const turns=[{role:"user",content:"Python kodu yaz, özel referans ABC-123"},{role:"assistant",content:"Örnek"},{role:"user",content:"Son yanıtını daha kısa ve maddeler halinde özetle."}];
 assert.equal(contextualRoutingHint(turns,true)," kod");
 assert.equal(contextualRoutingHint(turns,false),"");
});

test("short algebra equations route to reasoning without matching arbitrary text",()=>{
 for(const q of ["3x+7=28","2x - 5 = 11","3x+7=28 x kaç?","y=2*x+4"])assert.equal(routingTask(q,0),"reasoning",q);
 assert.equal(routingTask("React nedir?",0),"chat");
 assert.equal(routingTask("x = açıklama",0),"chat");
});

test("model output caps reject invalid dimensions instead of returning NaN",()=>{
 const model=mk("fixture/free:free",{context:8000,maxCompletionTokens:2000});
 assert.equal(modelOutputLimit(model,7000,4096),1000);
 assert.equal(modelOutputLimit(model,100,4096),2000);
 for(const invalid of [-1,NaN,Infinity,1.5]){
  assert.equal(modelOutputLimit(model,invalid,4096),0);
  assert.equal(modelOutputLimit(model,100,invalid),0);
  assert.equal(modelOutputLimit({...model,context:invalid},100,4096),0);
 }
});
test("linear model selection preserves deterministic ties for large catalogs",()=>{
 const models=Array.from({length:200},(_,i)=>mk("fixture/model-"+String(i).padStart(3,"0")+":free"));
 let calls=0;
 const chosen=chooseModel([...models].reverse(),"auto","","Merhaba",0,100,()=>{calls++;return 0;});
 assert.equal(chosen.id,models[0].id);assert.equal(calls,200);
 assert.equal(chooseModel(models,"auto","","Merhaba",0,100).id,chosen.id);
});

test("classified priority preserves routing preferences for all task classes",()=>{
 const {vision,code,recentCode,reasoning,chat,fallback}=FREE_MODELS;
 for(const [query,images,input,task,expected] of [
  ["Explain image",1,100,"vision",[vision,fallback]],
  ["SQL sorgusu yaz",0,100,"code",[code,recentCode,reasoning,chat,fallback]],
  ["3x+7=28",0,100,"reasoning",[reasoning,chat,fallback]],
  ["Merhaba",0,13000,"long",[reasoning,chat,fallback]],
  ["Merhaba",0,100,"chat",[chat,fallback,reasoning,code,recentCode]]
 ]){
  assert.equal(routingTask(query,images,input),task);
  assert.deepEqual(modelPriorityForTask(task),expected);
  assert.deepEqual(modelPriority(query,images,input),expected);
 }
});
test("Auto with no eligible free candidates does not sample health",()=>{
 assert.equal(chooseModel([mk("paid",{prompt:.01}),mk("small",{context:100})],"auto","","Merhaba",0,100,()=>{throw Error("health must not be sampled");}),undefined);
});

test("planner observed latency and failure outweigh cosmetic metadata preferences",()=>{
 const preferred=mk("fixture/fast:free",{supported:["response_format","temperature"]});
 const alternate=mk("fixture/other:free",{supported:["response_format"]});
 assert.equal(chooseModel([preferred,alternate],"auto","","Kısa sınıflandırma ve JSON",0,2000,id=>id===preferred.id?-3:0,"planner").id,alternate.id);
 assert.equal(chooseModel([preferred,alternate],preferred.id,"","Merhaba",0,100,id=>-5).id,preferred.id);
});

test("cooldown classification ignores unrelated, paid, excluded and undersized models",()=>{
 const models=[mk("text"),mk("small",{vision:true,context:4096}),mk("paid",{vision:true,prompt:.01}),mk("excluded",{vision:true})];
 const args={images:1,inputTokens:8192,exclude:"excluded"};
 assert.equal(hasBlockedEligibleFreeModel(models,args,()=>true),false);
 assert.equal(hasBlockedEligibleFreeModel([...models,mk("vision",{vision:true})],args,id=>id==="vision"),true);
 assert.equal(hasBlockedEligibleFreeModel([...models,mk("vision",{vision:true})],{...args,nativeVideo:true},()=>true),false);
 assert.equal(hasBlockedEligibleFreeModel([mk("native",{nativeVideo:true})],{images:0,inputTokens:8192,nativeVideo:true},()=>true),true);
});
