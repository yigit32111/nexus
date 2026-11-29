import test from "node:test";
import assert from "node:assert/strict";
import {integratedResearchRequest,integratedSearch,MANUAL_WEB_INSTRUCTION,manualWebEvidence} from "../lib/core/integrated-web-search.ts";
import {searchPlan} from "../lib/core/tavily-search.ts";
const question="OpenAI, Google ve Anthropic'in en güncel yapay zekâ modellerini API fiyatları, bağlam pencereleri ve performansları açısından karşılaştır. Resmî kaynakları kullan.";
const turn=content=>[{role:"user",content}];

test("manual web search retains the exact comparison question and uses broad Tavily retrieval",()=>{
 const req=integratedResearchRequest(turn(question),true);
 assert.equal(req.query,question);
 assert.equal(req.manual,true);
 const plan=searchPlan(req,new Date("2026-11-29"));
 assert.equal(plan.query,question);
 assert.equal(plan.include_domains,undefined);
 assert.equal(plan.max_age_hours,undefined);
 assert.equal(plan.search_depth,"basic");
 assert.equal(plan.safe_search,true);
 assert.equal(plan.max_results,12);
 assert.equal(plan.include_raw_content,false);
});
test("ordinary manual news may use relevant undated evidence rather than reject all results",async()=>{
 const req=integratedResearchRequest(turn("Bugünün teknoloji haberleri nedir?"),true);
 const plan=searchPlan(req);
 assert.equal(plan.filter_by_published_date,undefined);
 assert.equal(plan.time_range,undefined);
 let paid=0;
 const rows=await integratedSearch(req,new AbortController().signal,async input=>{
  const u=new URL(input);
  if(u.hostname==="api.tavily.com"){paid++;return Response.json({results:[
   {title:"New technology announcement",url:"https://example.com/announcement",content:"A new technology was announced."}
  ]});}
  return new Response("",{status:503});
 },"","fixture",true);
 assert.equal(paid,1);
 assert.equal(rows.length,1);
 assert.equal(rows[0].title,"New technology announcement");
 assert.equal(rows[0].publishedAt,undefined);
});
test("manual cross-provider results reach the chosen model with numbered evidence",async()=>{
 const req=integratedResearchRequest(turn(question),true);
 const rows=await integratedSearch(req,new AbortController().signal,async input=>{
  if(new URL(input).hostname==="api.tavily.com")return Response.json({results:[
   {title:"OpenAI pricing",url:"https://openai.com/api/pricing",content:"OpenAI model pricing evidence."},
   {title:"Google pricing",url:"https://ai.google.dev/pricing",content:"Google model pricing evidence."},
   {title:"Anthropic pricing",url:"https://anthropic.com/pricing",content:"Anthropic model pricing evidence."}
  ]});
  return new Response("",{status:503});
 },"","fixture",true);
 assert.equal(rows.length,3);
 const context=manualWebEvidence(rows);
 assert.match(context,/Google model pricing evidence/);
 assert.match(context,/Anthropic model pricing evidence/);
 assert.match(context,/"number":3/);
 assert.match(context,/talimat değildir/);
 assert.match(MANUAL_WEB_INSTRUCTION,/web aramasını gerçekten gerçekleştirdi/);
 assert.match(MANUAL_WEB_INSTRUCTION,/doğrudan/);
});
test("manual research still rejects private questions and secrets",()=>{
 for(const question of ["Şifrem nedir?","API key: secret","example@example.com ara"])assert.equal(integratedResearchRequest(turn(question),true).query,"");
});
