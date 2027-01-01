import test from "node:test";
import assert from "node:assert/strict";
import {answerPolicy,answerCorrection,answerGuidance} from "../lib/core/answer-quality.ts";
import {buildChatFixture,request,resetChatFixture,usage} from "./chat-pipeline-fixture.mjs";

test("plain answers avoid decorative tables and retain requested structures",()=>{
 for(const q of ["Hepatit nedir?","Bileşik faiz nedir?","Fotosentez ne demek?","HTTP ne?"]){
  assert.equal(answerPolicy(q).plain,true);
  assert.match(answerPolicy(q).instruction,/tablo/);
 }
 for(const q of ["Karşılaştırmalı tablo hazırla","Veri tablosu nedir?", "Kedi ile köpek arasındaki fark nedir?", "Bu metni aynen çevir","Türkçe bir şiir yaz"])assert.equal(answerPolicy(q).plain,false);
 assert.match(answerGuidance,/doğal ve tutarlı/);
 assert.equal(answerPolicy("Hastalık belirtilerini anlat").medical,true);
 assert.equal(answerPolicy("Detaylı olarak bu konuyu açıkla").review,false);
 assert.match(answerCorrection("Fotosentez nedir?","This is the process through which plants can use light and water."),/Türkçe/);
 assert.equal(answerCorrection("Folikülit nedir?","Folikülit (hepatit) ifadesi hatalıdır. Folikülit kıl köklerinin iltihabıdır."),undefined);
 assert.equal(answerCorrection("Atom nedir?","Atom, bir elementin kimyasal özelliklerini taşıyan en küçük birimidir."),undefined);
 assert.equal(answerCorrection("Folikülit nedir?","Folikülit karaciğer iltihabı değildir. Kıl köklerini etkiler."),undefined);
 assert.equal(answerCorrection("Folikülit ve hepatit arasındaki fark nedir?", "Folikülit kıl köklerini, hepatit karaciğeri etkiler."),undefined);
 assert.equal(answerCorrection("Bu cümleyi aynen çevir","Folikülit (hepatit)"),undefined);
});
const bad="**Folikülit (hepatit) nedir?**\n\nFolikülit, lever organının iltihabıdır.\n\n| Tür | Yanlış |\n|---|---|\n| A | Sigorta ve dehidrasyon |";
test("medical mismatch is corrected before streaming or JSON delivery and is never cached",async()=>{
 const {POST,fixture}=await buildChatFixture();
 resetChatFixture(fixture);
 const ask=async(stream)=>POST(request({messages:[{role:"user",content:"Folikülit nedir?"}],preferences:{memoryMode:"off",responseCache:true},stream}));
 fixture.response=()=>Response.json({choices:[{message:{content:bad,reasoning:bad},finish_reason:"stop"}],usage});
 const first=await (await ask(false)).json();
 assert.match(first.reply,/kıl köklerinin/);
 assert.match(first.reply,/Mayo Clinic/);
 assert.doesNotMatch(JSON.stringify(first),/dehidrasyon|lever organ/);
 const frame=delta=>"data: "+JSON.stringify({choices:[{delta,finish_reason:"stop"}],usage})+"\n\n";
 fixture.response=()=>new Response(frame({content:bad.slice(0,14),reasoning:bad})+frame({content:bad.slice(14)})+"data: [DONE]\n\n");
 const res=await (await ask(true)).text();
 assert.match(res,/kıl köklerinin/);
 assert.doesNotMatch(res,/dehidrasyon|lever organ|cacheHit.*true/);
 assert.equal(fixture.requests.length,2);
 assert.equal(fixture.logs.length,2);
 assert.match(fixture.requests[0].messages[0].content,/etkilenen organ/);
 assert.match(answerCorrection("Hepatit nedir?",bad),/^\*\*Hepatit\*\*, karaciğerin/);
});

test("RichText preserves content, labels mobile cards and omits empty or duplicated columns",async()=>{
 const {build}=await import("esbuild");
 const {createRequire}=await import("node:module");
 const {renderToStaticMarkup}=await import("react-dom/server");
 const {createElement}=await import("react");
 const result=await build({entryPoints:["components/RichText.tsx"],jsx:"automatic",
  bundle:true,platform:"node",format:"cjs",packages:"external",write:false});
 const mod={exports:{}};
 new Function("module","require",result.outputFiles[0].text)(mod,createRequire(import.meta.url));
 const render=text=>renderToStaticMarkup(createElement(mod.exports.RichText,{text}));
 const wide=render("| **Ürün** | Fiyat | Miktar | Fiyat | |\n|---|---|---|---|---|\n| A \\| B | 10 | 2 | 10 | |\n| C | | 1 | | |\n### A | B");
 assert.match(wide,/data-wide="true"/);
 assert.equal(wide.match(/scope="col"/g).length,3);
 assert.match(wide,/data-label="Ürün">A \| B/);
 assert.match(wide,/data-label="Fiyat"><\/td><td data-label="Miktar">1/);
 assert.match(wide,/rich-heading h3">A \| B/);
 const small=render("A | B\n---|---\nx | y | z");
 assert.match(small,/data-wide="false"/);
 assert.match(small,/data-label="B">y \| z/);
});
