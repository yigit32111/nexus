import test from "node:test";
import assert from "node:assert/strict";
import {automaticIntelligence} from "@nexus-ai1/intelligence";
import {researchUrlKey,sanitizeWebSources,fuseResearchRanks,boundedEvidencePrefix} from "@nexus-ai1/research";
import {chooseFreeModel,isFreeModel,modelOutputLimit} from "@nexus-ai1/router";

test("local planning honors no-web preference",()=>{
  const scope={attachments:false,comparison:false,live:false};
  const plan=automaticIntelligence("Search the web for current news",{webAccess:false},scope);
  assert.equal(plan.webAllowed,false);
  assert.equal(plan.expandResearch,false);
  assert.equal(plan.forceWeb,false);
  assert.equal(automaticIntelligence("2 + 3?",{},scope).plannerAllowed,false);
});
test("research rejects unsuitable URL syntax and deduplicates tracking variants",()=>{
  assert.deepEqual(sanitizeWebSources([{title:"Bad",url:"http://example.com"}]),[]);
  assert.equal(researchUrlKey("https://example.com/docs?utm_source=test"),"https://example.com/docs");
  const {rows}=fuseResearchRanks([[{title:"A",url:"https://example.com/docs?utm_source=test"}],[{title:"A",url:"https://example.com/docs"}]]);
  assert.equal(rows.length,1);
  assert.equal(boundedEvidencePrefix("one two three",9),"one two…");
});
test("router filters paid and undersized models",()=>{
  const free={id:"example/free",context:32000,vision:false,prompt:0,completion:0,request:0,image:0,supported:[]};
  const paid={...free,id:"example/paid",prompt:0.001};
  assert.equal(isFreeModel(paid),false);
  assert.equal(chooseFreeModel([paid,free],"hello",{inputTokens:100})?.id,free.id);
  assert.equal(chooseFreeModel([paid],"hello",{inputTokens:100}),undefined);
  assert.equal(chooseFreeModel([free],"hello",{inputTokens:32000}),undefined);
  assert.equal(modelOutputLimit(free,100,800),800);
});
import {verifyClaims,sourceKind} from "@nexus-ai1/research";
test("consumer can review a claim offline without a service key",()=>{
 const row={url:"https://docs.example.org/fees",title:"Fees",excerpt:"Monthly price is 15 USD."};
 assert.equal(sourceKind(row),"DOCUMENTATION");
 assert.equal(verifyClaims("Monthly price is 12 USD [web 1]",[row])[0].status,"CONTRADICTED");
});
import {evidenceManifest} from "@nexus-ai1/research";
test("portable provenance preserves URL identity after ranking and fingerprints only available text",async()=>{
 const a={title:"Study",url:"https://example.org/?page=2&utm_source=test",excerpt:"Evidence",coverage:"Tavily arama alıntısı"};
 const b={title:"Other",url:"https://example.net"};
 const [first,other]=await evidenceManifest([a,b],"Study");
 const [,next]=await evidenceManifest([b,{...a,url:"https://example.org/?page=2",excerpt:"Correction"}],"Study");
 assert.equal(first.sourceId,next.sourceId);
 assert.notEqual(first.citation,next.citation);
 assert.notEqual(first.contentHash,next.contentHash);
 assert.equal(first.retrievedAt,null);
 assert.equal(other.contentHash,null);
 assert.equal(first.evidenceType,"snippet");
 await assert.rejects(evidenceManifest([a,a],"Study"));
});
