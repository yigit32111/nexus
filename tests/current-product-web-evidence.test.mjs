import test from "node:test";
import assert from "node:assert/strict";
import {integratedResearchRequest,integratedSearch,prepareWebSources} from "../lib/core/integrated-web-search.ts";
import {generalSearchTerms,generalSourceDomains,rankResearchResults} from "../lib/core/chat-web-research.ts";
import {productPageEvidence,officialProductSearch} from "../lib/core/official-product-search.ts";

const question="NVIDIA'nın en yeni ekran kartı hangisi?";
test("newest hardware questions trigger automatic search with relevant manufacturer",()=>{
 const req=integratedResearchRequest([{role:"user",content:question}]);
 assert.equal(req?.fresh,true);
 assert.deepEqual(generalSearchTerms(question),["NVIDIA","GPU"]);
 assert.deepEqual(generalSourceDomains(question),["nvidia.com"]);
 const ranked=rankResearchResults([{title:"GeForce RTX graphics cards",url:"https://www.nvidia.com/geforce/"},{title:"NVIDIA graphics cards",url:"https://nvidia.com.example.org/fake"}],question,"general",true);
 assert.equal(ranked.length,1);
});
test("official catalog text extracts product names, ignores scripts and navigation",()=>{
 const html="<main><nav>RTX 99 Series</nav><script>RTX 9999</script><h1>GeForce RTX™ 50 Series</h1><p>RTX 5090 and RTX 5080</p></main>";
 const text=productPageEvidence(html,/RTX[™®]?\s+\d{2,4}(?:\s+Series)?\b/gi);
 assert.match(text,/RTX™ 50 Series/);
 assert.match(text,/RTX 5090/);
 assert.doesNotMatch(text,/9999|99 Series/);
});
test("public indexes failing does not prevent reading the live official product catalog",async()=>{
 const calls=[];
 const request=integratedResearchRequest([{role:"user",content:question}]);
 const results=await integratedSearch(request,new AbortController().signal,async input=>{
  const u=new URL(input);calls.push(u);
  if(u.hostname==="www.nvidia.com")return new Response("<main><h1>GeForce RTX™ 50 Series</h1><p>RTX 5090, RTX 5080</p></main>");
  return new Response("",{status:503});
 },"");
 assert.equal(results.length,2);
 assert.ok(results.every(s=>s.coverage.startsWith("Resmî")));
 assert.ok(results.some(s=>s.excerpt.includes("RTX 5090")));
 assert.ok(calls.some(u=>u.hostname==="news.google.com"&&u.searchParams.get("q").includes("site:nvidia.com")));
 assert.ok(calls.every(u=>["www.nvidia.com","api.gdeltproject.org","news.google.com","tr.wikipedia.org","en.wikipedia.org"].includes(u.hostname)));
});
test("current catalogs are not used as historical proof",async()=>{
 let count=0;
 const rows=await officialProductSearch("NVIDIA 1999 ekran kartı",new AbortController().signal,async()=>{count++;return new Response("")});
 assert.deepEqual(rows,[]);
 assert.equal(count,0);
});
test("recent relevant items are ranked above equally credible stale items",()=>{
 const today=new Date().toISOString().slice(0,10);
 const rows=prepareWebSources([{title:"old",url:"https://www.nvidia.com/old",excerpt:"old",publishedAt:"2021-01-01"},{title:"recent",url:"https://www.nvidia.com/recent",excerpt:"recent",publishedAt:today}],true);
 assert.equal(rows[0].title,"recent");
});
