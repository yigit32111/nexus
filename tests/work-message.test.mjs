import test from "node:test";
import assert from "node:assert/strict";
import {workspaceTools} from "../components/WorkspaceToolCatalog.ts";
import {planWorkMessage,wantsCurrentWeb} from "../lib/workspace/work-message.ts";
import {composerActions} from "../lib/chat/workspace-composer.ts";
import {currentWorkRows,parseRates,workLiveSources} from "../lib/core/work-live-sources.ts";

function submit(area,input,options={}){
 const opened=[];
 let sent=0;
 composerActions({
  area,composer:{input},activeChat:{id:"one",messages:[]},files:[],attachmentReadRef:{current:false},abortRef:{current:null},
  forwardWorkDraft:{current:null},send:()=>{sent++;},setNotice:()=>{},suggestWork:()=>assert.fail("Unexpected classifier call"),
  openWork:plan=>opened.push(plan.tool),...options,
 }).submitComposer();
 return {opened,sent};
}
test("all 14 names open only from Work, without model calls or dispatch in Chat",()=>{
 assert.equal(workspaceTools.length,14);
 for(const {id,label} of workspaceTools){
  const request=label+" aç";
  assert.deepEqual(submit("work",request),{opened:[id],sent:0},label);
  assert.deepEqual(submit("chat",request).opened,[],label);
 }
});
test("natural requests, negative commands, files and questions",()=>{
 for(const [prompt,tool] of [
  ["Dalga simülasyonu yap","science-simulator"],["y=x²+4 fonksiyonunun grafiğini çiz","math-studio"],
  ["Öğrenme geçmişimi göster","student-dashboard"],["PDF okuyucuyu aç","pdf-reader"],
  ["Almanca için ders programı hazırla","planner"],["Biyolojiden beni çalıştır","study"],
  ["Yeni proje oluştur","projects"],["Web'de uzay teleskoplarını ara","research"],
  ["Verilerden grafik oluştur","chart"],["Python kodu çalıştır","code"],
  ["Bir Excel dosyası oluştur","files"],["Bu konuyu iki modele sor","compare"],
  ["Onayımla adım adım ilerle","agent"],["Bir iş akışı oluştur","workflow"],
 ])assert.equal(planWorkMessage(prompt)?.tool,tool,prompt);
 for(const prompt of ["Derin araştırma nasıl yapılır?","Araştırma yapma","Code Lab açma","What is deep research?","Grafik nedir?","Sadece anlat","Bunu internete bakmadan açıkla"]){
  assert.equal(planWorkMessage(prompt),null,prompt);
 }
 assert.deepEqual(submit("work","İklimi araştır",{files:[{type:"text/plain",dataUrl:""}]}).opened,[]);
 assert.deepEqual(submit("work","NASA araştır",{activeChat:{projectId:"private",messages:[]}}).opened,[]);
});
test("research depth, subject and follow-on stages stay separate",()=>{
 for(const [prompt,query,deep] of [
  ["NASA hakkında derin araştırma yap","NASA",true],["İnternette NASA hakkında araştırma yap","NASA",false],
  ["Bu konuyu kaynaklarla araştır: Mars","Mars",false],["Deep research: volcanoes","volcanoes",true],
  ["Bu haftanın teknoloji haberlerini araştır","Bu haftanın teknoloji haberlerini",false],
  ["Bugünün haberlerini derinlemesine araştır","Bugünün haberlerini",true],
 ]){
  const plan=planWorkMessage(prompt);
  assert.equal(plan.tool,"research",prompt);
  assert.equal(plan.query,query,prompt);
  assert.equal(plan.deep,deep,prompt);
 }
 const job=planWorkMessage("İklim değişikliğini araştır ve bir sunum hazırla");
 assert.deepEqual(job.steps,["research","files"]);
 assert.equal(job.query,"İklim değişikliğini");
 assert.equal(job.format,"pptx");
 assert.equal(wantsCurrentWeb("Dolar kaç TL?"),true);
 assert.equal(wantsCurrentWeb("Bugün nasılsın?"),false);
 assert.equal(planWorkMessage("Mars için akademik makaleleri araştır").academic,true);
 assert.equal(planWorkMessage("Fenerbahçe hakkında rapor").query,"Fenerbahçe");
 assert.equal(wantsCurrentWeb("Bugün hava durumu nasıl?"),true);
 assert.equal(wantsCurrentWeb("Bugün hakkında şiir yaz"),false);
 assert.equal(wantsCurrentWeb("Web kullanma, bugünün haberleri neler?"),false);
});
test("stale and future dates never establish current facts, and a fixed catalogue needs no fake date",async()=>{
 const now=new Date("2026-11-25T12:00:00Z");
 const official=(await workLiveSources("En son Python sürümü",undefined,AbortSignal.timeout(1000),async(url,init)=>{
  assert.equal(url,"https://www.python.org/downloads/");
  assert.equal(init.cache,"no-store");
  assert.equal(init.redirect,"error");
  return new Response('<a href="/downloads/release/python-3130/">Download Python 3.13.0</a>');
 }))[0];
 const rows=[official,{coverage:"Haber başlığı",publishedAt:"2026-11-23"},{publishedAt:"2026-11-26"},{coverage:"Vikipedi özeti"}];
 assert.deepEqual(currentWorkRows(rows,"bugün",now),[official]);
 const xml='<Tarih_Date Tarih="24.11.2026"><Currency CurrencyCode="USD"><Unit>1</Unit><ForexBuying>11.1234</ForexBuying><ForexSelling>11.2222</ForexSelling></Currency></Tarih_Date>';
 assert.equal(parseRates(xml,"dolar kaç TL",now)[0].publishedAt,"2026-11-24");
 assert.deepEqual(parseRates(xml,"dolar kaç TL",new Date("2026-12-05T11:00Z")),[]);
});

test("Work sends ordinary tasks once through the conversation without launching an editor",()=>{
 for(const prompt of [
  "Araştırma yap","NASA hakkında derin araştırma yap","İnternette NASA hakkında araştırma yap",
  "Bu konuyu kaynaklarla araştır: Mars","Research this topic with sources: space",
  "y=x²+4 fonksiyonunun grafiğini çiz","f(x)=x² fonksiyonunun türevini açıkla",
  "2025 verilerinden grafik oluştur","Enerji hakkında bir Excel dosyası oluştur",
  "Yarın biyoloji sınavım var beni çalıştır","Almanca ders programı hazırla","İkinci bir bakış açısı ver",
 ])assert.deepEqual(submit("work",prompt),{opened:[],sent:1},prompt);
});

test("Work preserves local controls and approval steps for interactive operations",()=>{
 for(const [prompt,tool] of [
  ["Dalga simülasyonu yap","science-simulator"],["Öğrenme geçmişimi göster","student-dashboard"],
  ["PDF okuyucuyu aç","pdf-reader"],["Yeni proje oluştur","projects"],["Python kodu çalıştır","code"],
  ["Bu konuyu iki modele sor","compare"],["Onayımla adım adım ilerle","agent"],
  ["Bir iş akışı oluştur","workflow"],["İklimi araştır ve sunum hazırla","research"],
  ["Mars için akademik makaleleri araştır","research"]
 ])assert.deepEqual(submit("work",prompt),{opened:[tool],sent:0},prompt);
});
