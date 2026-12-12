import test from "node:test";
import assert from "node:assert/strict";
import {routingTask} from "../lib/core/plans.ts";
import {automaticIntelligence} from "../lib/core/automatic-intelligence.ts";
import {chooseModel} from "../lib/core/model-policy.ts";
import {permitsDispatch} from "../lib/chat/reservation-policy.ts";
const plan=(q,prefs={},extra={})=>automaticIntelligence(q,prefs,{attachments:false,comparison:false,live:false,...extra});
test("bounded Turkish transcription errors and alternate word order select tasks",()=>{
 for(const q of ["Bir fonksyion yaz","Yaz lütfen bir fonkisyon","Pythno ile örnek hazırla"])assert.equal(routingTask(q,0,120),"code",q);
 for(const q of ["62 × 4 hespla","3x + 2 = 4 denklme"])assert.equal(routingTask(q,0,120),"reasoning",q);
 assert.equal(routingTask("Bir fonksyion yaz",1,120),"vision");
});
test("self-contained transforms and math skip planning without enabling search",()=>{
 for(const q of ["Lütfen 62 × 4 hesapla","Hespla: 27 / 9","Şunu Türkçeye çeivr: Hello","Kısaca özetle: Bir deneme","Denklemi çöz: 2x + 1 = 9"]){
  assert.equal(plan(q).plannerAllowed,false,q);
  assert.equal(plan(q).avoidAutomaticWeb,true);
  assert.equal(plan(q).expandResearch,false);
  assert.equal(plan(q,{thinkingMode:"deep"}).plannerAllowed,true);
  assert.equal(plan(q,{},{contextual:true}).plannerAllowed,true);
 }
 for(const q of ["Bunu çevir","Şunu özetle:","3 × 4 hesapla ve araştır","Bunu düzelt: önceki yanıt"])assert.equal(plan(q).plannerAllowed,true,q);
 assert.equal(plan("Şunu özetle: benim şifrem").publicShort,false);
});
test("Auto cannot dispatch paid quotes including a zero reservation or a paid default",()=>{
 const free={id:"basic",context:16000,prompt:0,completion:0,cachedInputCeiling:0,request:0,image:0,vision:false,supported:[]};
 assert.ok(permitsDispatch(true,false,{model:free,reserve:0}));
 assert.equal(permitsDispatch(true,true,{model:free,reserve:0}),false);
 assert.equal(permitsDispatch(true,false,{model:free,reserve:1}),false);
 for(const field of ["image","request","cachedInputCeiling","prompt","completion"]){
  const paid={...free,id:"priced",[field]:0.000001};
  assert.equal(permitsDispatch(true,false,{model:paid,reserve:0}),false);
  for(const choice of ["auto",""])assert.equal(chooseModel([paid],choice,"priced","",0,30),undefined);
  assert.equal(chooseModel([paid,free],"auto","priced","",0,30).id,"basic");
 }
});
