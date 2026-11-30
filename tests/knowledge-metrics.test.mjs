import test from "node:test";
import assert from "node:assert/strict";
import {newKnowledgeMetrics,noteLexical,noteSelected,sanitizeKnowledgeMetrics} from "../lib/core/knowledge-metrics.ts";
import {responseMetrics,sanitizeMetrics} from "../lib/core/response-metrics.ts";
const a={fileName:"a",content:"lexical"},b={fileName:"b",content:"semantic"},c={fileName:"c",content:"another"};
test("lexical search without consent is not reported as vector search",()=>{
 const m=newKnowledgeMetrics(2);
 noteLexical(m,[a],3);m.reason="consent_off";
 assert.equal(sanitizeKnowledgeMetrics(m).mode,"lexical");
 assert.equal(m.vectorStatus,"not_requested");
});
test("hybrid is reported only when vector and lexical matches contribute to final context",()=>{
 const m=newKnowledgeMetrics(3);noteLexical(m,[a],2);m.vectorMatches=2;m.bestSimilarity=0.87;
 noteSelected(m,[a,b],[a],[b,c]);
 assert.equal(m.mode,"hybrid");assert.equal(m.selectedVectors,1);
 assert.equal(sanitizeKnowledgeMetrics(m).bestSimilarity,0.87);
 noteSelected(m,[a],[a],[b,c]);assert.equal(m.mode,"lexical");assert.equal(m.vectorStatus,"no_matches");
 noteSelected(m,[b],[a],[b,c]);assert.equal(m.mode,"vector");
});
test("same result may receive both lexical and vector ranking signals",()=>{
 const m=newKnowledgeMetrics(1);noteLexical(m,[a],1);m.vectorMatches=1;noteSelected(m,[a],[a],[a]);
 assert.equal(sanitizeKnowledgeMetrics(m).mode,"hybrid");
});
test("metadata is bounded and unknown or sensitive fields are stripped",()=>{
 const m={mode:"lexical",vectorStatus:"disabled",reason:"missing_key",scanned:2,selected:1,lexicalMatches:1,lexicalMs:0,bestSimilarity:2,embeddingMs:-1,vectorMatches:999,secret:"key",query:"private text"};
 const v=sanitizeMetrics({promptTokens:10,completionTokens:3,knowledge:m}).knowledge;
 assert.deepEqual(v,{mode:"lexical",vectorStatus:"disabled",scanned:2,selected:1,reason:"missing_key",lexicalMatches:1,lexicalMs:0});
 assert.equal(sanitizeKnowledgeMetrics({...m,mode:"hybrid"}),undefined);
 assert.equal(sanitizeKnowledgeMetrics({...m,scanned:121}),undefined);
 assert.equal(sanitizeKnowledgeMetrics({...m,mode:"none"}),undefined);
 assert.deepEqual(responseMetrics(undefined,10,3,{latencyMs:50,webSourceCount:0,knowledge:v}).knowledge,v);
});
