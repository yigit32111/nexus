import test from "node:test";
import assert from "node:assert/strict";
import {researchNeed,planResearch,missingEvidence} from "../lib/core/research-plan.ts";
import {sourceQuality,verifyClaims} from "../lib/core/research-quality.ts";
import {runSearchProvider,retryDelay} from "../lib/core/research-provider.ts";
const row={title:"Example fees",url:"https://example.org/fees",excerpt:"Example monthly price is 15 USD."};
test("bilingual need and multi-query limits preserve constraints",()=>{
 for(const [q,need] of [["Merhaba","NONE"],["Translate: latest news","NONE"],["TS API docs","REQUIRED"],["Dolar kuru","REQUIRED"],["Legal advice","HIGH_STAKES"],["Agensi şirketini araştır","DEEP_RESEARCH"]])assert.equal(researchNeed(q),need);
 for(const [mode,limit] of [["QUICK",2],["STANDARD",5],["DEEP",12]]){
  const q="Agensi şirketini araştır 2025 7.3.0 15 USD";
  const plan=planResearch(q,mode);
  assert.ok(plan.queries.length<=limit&&plan.queries.every(x=>x.includes(q)));
  assert.equal(new Set(plan.queries).size,plan.queries.length);
 }
 assert.ok(missingEvidence("pricing",[],false));
});
test("exact quote, mismatch, unrelated, partial and invalid citations",()=>{
 const claim=(s,id=1)=>verifyClaims(s+" [web "+id+"]",[row])[0].status;
 assert.equal(claim("Example monthly price is 15 USD"),"SUPPORTED");
 assert.equal(claim("Example monthly price is 16 USD"),"CONTRADICTED");
 assert.equal(claim("Nothing here"),"INSUFFICIENT_EVIDENCE");
 assert.equal(claim("Example monthly price"),"SUPPORTED");
 assert.equal(claim("Monthly Example price"),"PARTIALLY_SUPPORTED");
 assert.equal(claim("Example monthly price is 15 USD",4),"INSUFFICIENT_EVIDENCE");
});
test("quality weights normalized and copies do not corroborate",()=>{
 for(const q of ["news","history","API docs","pricing"]){
  const a=sourceQuality(row,q,[row,{...row,url:"https://other.org/x"}]);
  assert.ok(Math.abs(a.weights.reduce((a,b)=>a+b)-1)<1e-9);
  assert.equal(a.factors[4],0);
 }
});
test("provider circuit, Retry-After, cancellation, quota and timeout",async()=>{
 const args={providerId:"brave",query:"pricing",locale:"en",abortSignal:new AbortController().signal,timeout:10,maxResults:1,estimatedCost:null};
 assert.ok(retryDelay("30",1)>=30000);
 assert.equal((await runSearchProvider({...args,budget:0},async()=>[row])).errorType,"quota");
 assert.equal((await runSearchProvider({...args,abortSignal:AbortSignal.abort()},async()=>[row])).errorType,"cancelled");
 const result=await runSearchProvider(args,signal=>new Promise(resolve=>setTimeout(()=>resolve([row]),35)));
 assert.equal(result.errorType,"timeout");
 assert.equal((await runSearchProvider(args,async()=>[row])).errorType,"cooldown");
});
test("partial numbers, negation and different periods cannot establish a price",()=>{
 const status=excerpt=>verifyClaims("Example monthly price is 15 [web 1]",[{...row,excerpt}])[0].status;
 assert.equal(status("Example monthly price is 15.6 in 2024."),"PARTIALLY_SUPPORTED");
 assert.equal(status("Example monthly price is not 15."),"CONTRADICTED");
 assert.equal(status("Example monthly price is 10 quarterly."),"PARTIALLY_SUPPORTED");
});
test("health reflects HTTP rate limits, and success respects the candidate cap",async()=>{
 const args={providerId:"tavily",query:"Example",locale:"en",abortSignal:new AbortController().signal,timeout:1000,maxResults:1,estimatedCost:null};
 const adapter=async(signal,read)=>{
  await read("https://example.org",{signal});
  return [row,row];
 };
 const ok=await runSearchProvider(args,adapter,async()=>Response.json({}));
 assert.deepEqual(ok.sources,[row]);
 const limited=await runSearchProvider(args,adapter,async()=>new Response(null,{status:429,headers:{"Retry-After":"60"}}));
 assert.equal(limited.errorType,"rate_limit");
 assert.equal((await runSearchProvider(args,async()=>assert.fail("unexpected retry"))).errorType,"cooldown");
});
test("ranking penalizes advertising even with a high provider position",async()=>{
 const {rankEvidence}=await import("../lib/core/research-quality.ts");
 const ad={...row,title:"Sponsored example fees",url:"https://ads.example.org"};
 assert.equal(rankEvidence([ad,row],"example fees",new Map([[ad.url,6]]))[0],row);
 assert.ok(missingEvidence("API official documentation",[row,ad],false));
 assert.equal(researchNeed("Python for loop"),"NONE");
 assert.equal(researchNeed("Ankara"),"OPTIONAL");
});
test("sentence-level review shows both sides and respects qualifiers and decimal spellings",()=>{
 const check=(claim,excerpts)=>verifyClaims(claim+" [web 1]",excerpts.map((excerpt,i)=>({...row,excerpt,url:"https://example.org/"+i})))[0];
 const claim="Example monthly price is 15 USD";
 const supported="Headline. "+claim+". More details.";
 assert.equal(check(claim,[supported]).status,"SUPPORTED");
 const conflict=check(claim,[supported,"Details. Example monthly price is 16 USD."]);
 assert.equal(conflict.status,"CONTRADICTED");
 assert.deepEqual(conflict.conflicts,[2]);
 assert.equal(check(claim,["Example monthly price is 15.00 USD."]).status,"PARTIALLY_SUPPORTED");
 assert.equal(check("Example provides free access",["Example provides free access only during trials."]).status,"PARTIALLY_SUPPORTED");
 const invalid={...row,url:"http://localhost/private"};
 assert.equal(verifyClaims(claim+" [web 1]",[invalid,row])[0].status,"INSUFFICIENT_EVIDENCE");
 assert.equal(verifyClaims(claim+" [web 2]",[invalid,row])[0].status,"SUPPORTED");
});
import {evidenceManifest} from "../lib/core/research-provenance.ts";
test("provenance distinguishes metadata and document excerpts without inventing acquisition time",async()=>{
 const [source,other]=await evidenceManifest([{...row,coverage:"Tavily sayfa içeriğinden ilgili alıntılar"},{title:"Link",url:"https://example.net"}],"Example","2025-01-01T12:00:00Z");
 assert.equal(source.retrievedAt,"2025-01-01T12:00:00.000Z");
 assert.equal(source.evidenceType,"document_excerpt");
 assert.equal(source.provider,"tavily");
 assert.equal(other.evidenceType,"metadata");
 assert.equal(other.contentHash,null);
 assert.equal(other.provider,null);
 assert.equal((await evidenceManifest([row],"Example","unknown"))[0].retrievedAt,null);
 await assert.rejects(evidenceManifest([row,row],"Example"));
});
