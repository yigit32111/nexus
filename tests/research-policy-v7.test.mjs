import test from "node:test";
import assert from "node:assert/strict";
import {researchFreshnessHours,dayKey} from "../lib/core/news-freshness.ts";
import {prepareWebSources,integratedSearch} from "../lib/core/integrated-web-search.ts";
import {mergeEvidence} from "../lib/core/research-intelligence.ts";
import {researchUrlKey} from "../lib/core/web-source.ts";
import {searchPlan} from "../lib/core/tavily-search.ts";
import {collectResearchSources} from "../lib/core/research-collection.ts";
const now=new Date("2026-12-08T12:00:00Z");
const req=query=>({query,topic:"general",fresh:true});
test("freshness follows the question rather than forcing every latest-product search into 24 hours",()=>{
 assert.equal(researchFreshnessHours(req("En son NVIDIA ekran kartı hangisi?"),now),2160);
 assert.equal(researchFreshnessHours(req("Bugünkü döviz kuru nedir?"),now),24);
 assert.equal(researchFreshnessHours(req("Türkiye güncel enflasyon oranı"),now),720);
 assert.equal(researchFreshnessHours(req("2020 model fiyatı"),now),undefined);
 assert.equal(searchPlan({...req("Bugünkü teknoloji haberleri"),topic:"news",manual:true},now).filter_by_published_date,true);
});
test("tracking links deduplicate without erasing article identity",()=>{
 assert.equal(researchUrlKey("https://example.com/a?id=1&utm_source=mail"),researchUrlKey("https://example.com/a?fbclid=x&id=1"));
 assert.notEqual(researchUrlKey("https://example.com/a?id=1"),researchUrlKey("https://example.com/a?id=2"));
 assert.equal(researchUrlKey("http://127.0.0.1"),null);
 const r={title:"Relevant evidence",url:"https://example.com/a?id=1",excerpt:"Relevant evidence text"};
 assert.equal(prepareWebSources([r,{...r,url:r.url+"&utm_source=feed"}],false).length,1);
});
test("query relevance and source quality outrank unrelated long provider excerpts in both search passes",()=>{
 const relevant={title:"Türkiye enflasyon oranı",url:"https://www.tuik.gov.tr/report",excerpt:"Enflasyon oranı resmi istatistik tablosu.",coverage:"Resmî istatistik"};
 const other={title:"Football transfers",url:"https://example.com/news",excerpt:"Unrelated football transfer detail. ".repeat(40),coverage:"Tavily sayfa alıntıları"};
 assert.equal(prepareWebSources([other,relevant],true,true,"Türkiye enflasyon oranı")[0].url,relevant.url);
 assert.equal(mergeEvidence([relevant],[other],"Türkiye enflasyon oranı",true,true)[0].url,relevant.url);
});
test("manual dated news never backfills with old or undated rows",async()=>{
 const today=dayKey(new Date());
 const rows=await integratedSearch({query:"Bugünkü NVIDIA haberleri",topic:"news",fresh:true,newsWindow:"day",manual:true},new AbortController().signal,async(input)=>{
  if(new URL(input).hostname==="api.tavily.com")return Response.json({results:[
   {title:"Old news",url:"https://example.com/old",content:"Old NVIDIA news",published_date:"2020-01-01"},
   {title:"No date",url:"https://example.com/undated",content:"NVIDIA news"},
   {title:"New article",url:"https://example.com/story",content:"NVIDIA announcement",published_date:today}
  ]});
  return new Response("",{status:503});
 },"","fixture",true);
 assert.deepEqual(rows.map(r=>r.title),["New article"]);
});
test("a stalled provider cannot discard already completed evidence; cancellation still discards everything",{timeout:1000},async()=>{
 const deadline=new AbortController(),request=new AbortController();
 const row={title:"Source",url:"https://example.com/doc"};
 const pending=collectResearchSources([Promise.resolve([row]),new Promise(()=>{})],deadline.signal,request.signal);
 await Promise.resolve();deadline.abort();
 assert.deepEqual(await pending,[row]);
 const deadline2=new AbortController(),request2=new AbortController();
 const cancelled=collectResearchSources([Promise.resolve([row]),new Promise(()=>{})],deadline2.signal,request2.signal);
 await Promise.resolve();request2.abort();
 assert.deepEqual(await cancelled,[]);
});
