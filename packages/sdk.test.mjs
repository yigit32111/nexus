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

import {planRequest} from "@nexus-ai1/intelligence";
import {prepareEvidence,reviewEvidenceAnswer} from "@nexus-ai1/research";
import {planFreeRoute} from "@nexus-ai1/router";

test("request planning defaults to no external lookup and honors explicit public consent",()=>{
  const query="Search the web for React release notes";
  assert.equal(planRequest(query).recommendWeb,false);
  assert.equal(planRequest(query,{dataClassification:"public"}).externalLookupEligible,false);
  assert.equal(planRequest(query,{externalLookupConsent:true}).externalLookupEligible,false);
  const options={dataClassification:"public",externalLookupConsent:true};
  const plan=planRequest(query,options);
  assert.equal(plan.recommendWeb,true);
  assert.equal(plan.route,"research");
  assert.equal(planRequest(query,{...options,prefs:{webAccess:false}}).recommendWeb,false);
  assert.equal(planRequest("Do not browse; search the web for React",options).recommendWeb,false);
  assert.equal(planRequest(query,{...options,prefs:{multiStepResearch:false}}).multiStepResearch,false);
  assert.equal(planRequest(query,{...options,scope:{contextual:true}}).recommendWeb,false);
  assert.equal(planRequest(query,{...options,scope:{attachments:true}}).recommendWeb,false);
  assert.equal(planRequest("Search the web for user@example.com",{...options,prefs:{webSearch:true}}).recommendWeb,false);
  assert.ok(plan.reasons.includes("web-recommended"));
  assert.ok(!JSON.stringify(plan).includes(query));
});
test("request plan caching is opt-in and bounded; malformed input fails closed",()=>{
  assert.equal(planRequest("atom nedir",{dataClassification:"public"}).exactCacheEligible,false);
  assert.equal(planRequest("atom nedir",{dataClassification:"public",prefs:{responseCache:true}}).exactCacheEligible,true);
  assert.equal(planRequest("atom nedir",{dataClassification:"private",prefs:{responseCache:true}}).exactCacheEligible,false);
  assert.equal(planRequest("Search the web for React",{dataClassification:"public",prefs:{responseCache:true}}).exactCacheEligible,false);
  assert.throws(()=>planRequest(""));
  assert.throws(()=>planRequest("a".repeat(6001)));
  assert.throws(()=>planRequest("hello",{externalLookupConsent:"true"}));
  assert.throws(()=>planRequest("hello",{scope:{attachments:"false"}}));
  assert.throws(()=>planRequest("hello",{scope:{attachments:null}}));
});

test("evidence bundle deduplicates, bounds and freezes the final citation order",async()=>{
  const source={title:"Price",url:"https://docs.example.org/price?utm_source=test",excerpt:"Price is 4 USD."};
  const other={title:"Other",url:"https://example.net",excerpt:"Other evidence."};
  const groups=[[source,{title:"Bad",url:"http://example.org"}],[{...source,url:"https://docs.example.org/price"},other]];
  const original=JSON.stringify(groups);
  const bundle=await prepareEvidence(groups,"Price",{maxSources:1,retrievedAt:"2026-12-25T20:00:00Z"});
  assert.equal(JSON.stringify(groups),original);
  assert.equal(bundle.stats.inputRows,4);
  assert.equal(bundle.stats.invalidRows,1);
  assert.equal(bundle.stats.duplicateRows,1);
  assert.equal(bundle.stats.uniqueCandidates,2);
  assert.equal(bundle.sources.length,1);
  assert.equal(bundle.manifest[0].citation,1);
  assert.equal(bundle.manifest[0].canonicalUrl,"https://docs.example.org/price");
  assert.equal(bundle.manifest[0].retrievedAt,"2026-12-25T20:00:00.000Z");
  assert.match(bundle.manifest[0].sourceId,/^[a-f0-9]{64}$/);
  assert.ok(Object.isFrozen(bundle.sources));
  assert.ok(Object.isFrozen(bundle.sources[0]));
  assert.throws(()=>bundle.sources.push(other));
  const review=reviewEvidenceAnswer("Price is 4 USD [web 1]",bundle);
  assert.equal(review.counts.SUPPORTED,1);
  assert.equal(review.needsReview,false);
  const conflict=reviewEvidenceAnswer("Price is 5 USD [web 1]",bundle);
  assert.equal(conflict.counts.CONTRADICTED,1);
  assert.equal(conflict.needsReview,true);
  assert.equal(reviewEvidenceAnswer("uncited text",bundle).needsReview,true);
  assert.throws(()=>reviewEvidenceAnswer("text",{...bundle,manifest:[]}));
});
test("evidence bundle rejects oversized inputs and invalid acquisition times",async()=>{
  const source={title:"Example",url:"https://example.com"};
  await assert.rejects(prepareEvidence([[source]],"query",{maxSources:7}));
  await assert.rejects(prepareEvidence([[source]],"query",{retrievedAt:"2026-02-30T00:00:00Z"}));
  await assert.rejects(prepareEvidence([Array(41).fill(source)],"query"));
  await assert.rejects(prepareEvidence(Array(9).fill([source]),"query"));
  const sparse=await prepareEvidence([[source,,source]],"query");
  assert.equal(sparse.stats.invalidRows,1);
  assert.equal(sparse.stats.duplicateRows,1);
  const empty=await prepareEvidence([],"query");
  assert.equal(empty.stats.selectedSources,0);
  assert.equal(reviewEvidenceAnswer("Claim [web 1]",empty).needsReview,true);
});

const routeFixture={id:"example/fast",context:32000,vision:false,prompt:0,completion:0,request:0,image:0,supported:["response_format"],maxCompletionTokens:2048};
test("route planning produces bounded free-only fallbacks and rejection diagnostics",()=>{
  const other={...routeFixture,id:"example/other"};
  const duplicate={...routeFixture,id:"example/duplicate"};
  const models=[routeFixture,other,duplicate,{...duplicate,prompt:.001},
    {...routeFixture,id:"example/paid",completion:.001},{...routeFixture,id:"example/blocked"},
    {...routeFixture,id:"example/short",maxCompletionTokens:100},{...routeFixture,id:"example/no-format",supported:[]},
    {...routeFixture,id:"example/invalid",supported:null}];
  const seen=[];
  const route=planFreeRoute(models,"Hello",{inputTokens:100,desiredOutputTokens:1024,minOutputTokens:512,maxCandidates:2,
    blockedIds:["example/blocked"],requiredParameters:["response_format"],healthScore:id=>{seen.push(id);return 0;}});
  assert.equal(route.selected.id,"example/fast");
  assert.equal(route.selected.maxOutputTokens,1024);
  assert.deepEqual(route.fallbacks,[{id:"example/other",maxOutputTokens:1024}]);
  assert.equal(route.eligibleModels,2);
  assert.deepEqual(route.rejected,{invalid:1,duplicate:2,paid:1,blocked:1,capacity:1,parameters:1});
  assert.equal(seen.length,2);
  assert.equal(new Set(seen).size,2);
});
test("routing fails closed on bad prices, exhausted capacity, blocked and empty catalogs",()=>{
  const routeOptions={inputTokens:100};
  assert.equal(planFreeRoute([{...routeFixture,prompt:undefined}],"hello",routeOptions).selected,null);
  assert.equal(planFreeRoute([{...routeFixture,cachedInputCeiling:.01}],"hello",routeOptions).selected,null);
  assert.equal(planFreeRoute([routeFixture],"hello",{...routeOptions,nativeVideo:true}).selected,null);
  assert.equal(planFreeRoute([routeFixture],"hello",{...routeOptions,images:1}).selected,null);
  assert.equal(planFreeRoute([routeFixture],"hello",{inputTokens:32000}).selected,null);
  assert.equal(planFreeRoute([routeFixture],"hello",{...routeOptions,blockedIds:[routeFixture.id]}).selected,null);
  assert.equal(planFreeRoute([],"hello",routeOptions).selected,null);
  assert.throws(()=>planFreeRoute([routeFixture],"hello",{inputTokens:-1}));
  assert.throws(()=>planFreeRoute([routeFixture],"hello",{...routeOptions,maxCandidates:11}));
  assert.throws(()=>planFreeRoute([routeFixture],"hello",{...routeOptions,requiredParameters:Array(1)}));
});
