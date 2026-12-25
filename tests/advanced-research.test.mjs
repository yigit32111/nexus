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
