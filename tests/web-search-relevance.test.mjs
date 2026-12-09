import test from "node:test";
import assert from "node:assert/strict";
import {generalSearchTerms,generalSourceDomains,rankResearchResults} from "../lib/core/chat-web-research.ts";
import {integratedSearch,integratedResearchRequest} from "../lib/core/integrated-web-search.ts";
import {releaseEvidence,modelDocEvidence} from "../lib/core/official-release-search.ts";
const question="OpenAI'ın en güncel modeli hangisi?";
test("Turkish question words and possessives do not suppress relevant search results",()=>{
 assert.deepEqual(generalSearchTerms(question),["OpenAI","modeli"]);
 assert.deepEqual(generalSourceDomains(question),["openai.com"]);
 const rows=rankResearchResults([{title:"Latest GPT model",url:"https://openai.com/index/model",excerpt:"Official announcement"},{title:"OpenAI model",url:"https://openai.com.example.org/fake"}],question,"general",true);
 assert.equal(rows.length,1);
 assert.equal(rows[0].url,"https://openai.com/index/model");
});
test("official release notes extract dated evidence rather than navigation or scripts",()=>{
 const html="<main><script>Untrusted script</script><h2>November 23, 2026</h2><p>Example model announcement.</p></main>";
 assert.match(releaseEvidence(html),/^November 23, 2026 Example model announcement/);
 assert.equal(releaseEvidence("<html><p>Undated page</p></html>"),"");
});
test("screenshot regression uses official sources when indexes are unavailable",async()=>{
 const requests=[];
 const req=integratedResearchRequest([{role:"user",content:question}],true);
 const results=await integratedSearch(req,new AbortController().signal,async input=>{
  const url=new URL(input);requests.push(url);
  if(url.hostname==="developers.openai.com")return new Response("<main><h1>Models</h1><p>GPT-8 Example is our flagship model for reasoning.</p></main>");
  if(url.hostname==="help.openai.com")return new Response("<article><h2>November 23, 2026</h2><p>Example GPT release.</p></article>");
  if(url.hostname==="openrouter.ai")return Response.json({data:[{id:"openai/example",created:1700000000}]});
  return new Response("",{status:503});
 },"");
 assert.ok(results.some(s=>s.url.startsWith("https://help.openai.com/")));
 assert.equal(results[0].url,"https://developers.openai.com/api/docs/models");
 assert.ok(results.some(s=>s.coverage==="Canlı sağlayıcı kataloğu"));
 assert.ok(requests.some(u=>u.hostname==="news.google.com"&&u.searchParams.get("q").includes("site:openai.com")));
 assert.ok(requests.every(u=>["developers.openai.com","help.openai.com","openrouter.ai","api.gdeltproject.org","news.google.com","tr.wikipedia.org","en.wikipedia.org"].includes(u.hostname)));
});

test("official model docs require relevant model text",()=>{
 assert.match(modelDocEvidence("<main>GPT-8 Example is our flagship model.</main>"),/GPT-8/);
 assert.equal(modelDocEvidence("<main>Latest models unavailable</main>"),"");
});

test("explicit Turkish research and answer-format suffixes do not suppress a single-topic source",async()=>{
 const question="Fotosentez hakkında kaynaklı web araştırması yap ve iki cümleyle açıkla.";
 assert.deepEqual(generalSearchTerms(question),["Fotosentez"]);
 assert.deepEqual(generalSearchTerms("İki faktörlü kimlik doğrulama nedir?"),["İki","faktörlü","kimlik","doğrulama"]);
 const req=integratedResearchRequest([{role:"user",content:question}],true);
 assert.equal(req.query,question);
 const rows=await integratedSearch(req,new AbortController().signal,async input=>{
  const url=new URL(input);
  if(url.hostname==="tr.wikipedia.org"){
   assert.equal(url.searchParams.get("gsrsearch"),"Fotosentez");
   return Response.json({query:{pages:[{title:"Fotosentez",pageid:123,extract:"Fotosentez, ışık enerjisini kimyasal enerjiye dönüştüren bir süreçtir."}]}});
  }
  return new Response("",{status:503});
 },"","",false);
 assert.ok(rows.some(s=>s.title==="Fotosentez"&&s.excerpt.includes("ışık")));
 assert.deepEqual(rankResearchResults([{title:"Başka konu",url:"https://tr.wikipedia.org/?curid=4",excerpt:"İlgisiz içerik"}],question,"general",true),[]);
});
