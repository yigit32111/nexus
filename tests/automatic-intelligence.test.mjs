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
