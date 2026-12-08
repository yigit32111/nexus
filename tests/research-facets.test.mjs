import test from "node:test";
import assert from "node:assert/strict";
import {assessRequestedFacets,focusedFacetQuery,facetCoverageBonus} from "../lib/core/research-facets.ts";
import {assessEvidence,followupQuery,mergeEvidence} from "../lib/core/research-intelligence.ts";
const question="OpenAI Google Anthropic modellerini API fiyatları, bağlam pencereleri ve performans açısından karşılaştır";
const row=(name,excerpt,i=0)=>({title:name+" documentation",url:"https://example"+i+".com/"+name.toLowerCase(),excerpt:excerpt+" This is a documented source passage describing the requested topic with supporting details."});
test("comparison coverage tracks each requested provider and dimension rather than only source count",()=>{
 const rows=[row("OpenAI","OpenAI pricing per million tokens and context window.",1),row("Google","Google pricing and context window for Gemini.",2),row("Anthropic","Anthropic pricing and context window.",3)];
 const c=assessRequestedFacets(question,rows);
 assert.equal(c.requested,9);assert.equal(c.covered,6);
 assert.deepEqual(c.missing.map(x=>x.facet),["performance","performance","performance"]);
 assert.equal(assessEvidence(question,rows).adequate,false);
 assert.match(followupQuery(question,rows),/performance benchmark/);
});
test("focused second query preserves all original providers, explicit year and missing dimension",()=>{
 const q="OpenAI Google Anthropic 2025 API fiyatları karşılaştır";
 const rows=[row("OpenAI","OpenAI pricing per million tokens.",1)];
 const next=focusedFacetQuery(q,assessRequestedFacets(q,rows));
 for(const term of ["OpenAI","Google","Anthropic","2025","pricing"])assert.match(next,new RegExp(term,"i"));
 assert.equal((next.match(/2025/g)||[]).length,1);
 assert.ok(next.length<=250);
});
test("headlines, unsafe URLs and unrelated text cannot satisfy a requested dimension",()=>{
 const q="OpenAI bağlam penceresi";
 const rows=[{...row("OpenAI","Context window information",1),coverage:"Yayıncının RSS haber özeti"},{...row("OpenAI","Context window information",2),url:"https://127.0.0.1/"}];
 assert.equal(assessRequestedFacets(q,rows).covered,0);
 assert.equal(assessRequestedFacets("Fotosentez nedir?",rows).requested,0);
});
test("rarer dimension receives a bounded reranking bonus without replacing provenance",()=>{
 const q="OpenAI fiyatları ve bağlam penceresi";
 const pricing=[row("OpenAI","OpenAI pricing details.",1),row("OpenAI","OpenAI cost information.",2),row("OpenAI","OpenAI token pricing.",3)];
 const context=row("OpenAI","OpenAI context window.",4);
 const bonus=facetCoverageBonus(q,[...pricing,context]);
 assert.ok(bonus.get(context.url)>bonus.get(pricing[0].url));
 assert.ok([...bonus.values()].every(v=>v<=6));
 assert.ok(mergeEvidence(pricing,[context],q,true).some(r=>r.url===context.url));
});
