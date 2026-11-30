import test from "node:test";
import assert from "node:assert/strict";
import {filterVectorHits,VECTOR_THRESHOLD} from "../lib/core/vector-filter.ts";
import {sanitizeKnowledgeMetrics,newKnowledgeMetrics} from "../lib/core/knowledge-metrics.ts";
const scope=[{id:"a",hash:"fresh"},{id:"b",hash:"fresh"},{id:"c",hash:"fresh"}];
const hit=(doc_id,similarity,content_hash="fresh")=>({doc_id,similarity,content_hash});
test("raw similarity includes rejected low scores but never foreign or stale scores",()=>{
 const result=filterVectorHits([hit("a",0.32),hit("outside",0.99),hit("b",0.98,"stale"),hit("c",NaN),null],scope);
 assert.equal(result.accepted.length,0);
 assert.deepEqual(result.diagnostics,{rpcRows:5,rejectedScope:1,rejectedVersion:1,rejectedInvalid:2,rejectedLowScore:1,vectorThreshold:0.45,rawBestSimilarity:0.32});
});
test("negative similarity, empty rows and accepted threshold are distinguished",()=>{
 assert.equal(filterVectorHits([hit("a",-0.7)],scope).diagnostics.rawBestSimilarity,-0.7);
 assert.equal(filterVectorHits([],scope).diagnostics.rawBestSimilarity,undefined);
 const result=filterVectorHits([hit("a",VECTOR_THRESHOLD),hit("b",0.6),hit("c",1.000001)],scope);
 assert.equal(result.accepted.length,3);assert.equal(result.diagnostics.rawBestSimilarity,1);
});
test("diagnostics survive response sanitizer without identifiers or unbounded values",()=>{
 const m={...newKnowledgeMetrics(1),...filterVectorHits([hit("a",0.12)],scope).diagnostics,vectorMatches:0,privateId:"a"};
 const clean=sanitizeKnowledgeMetrics(m);
 assert.equal(clean.rawBestSimilarity,0.12);assert.equal(clean.rejectedLowScore,1);assert.equal(clean.privateId,undefined);
 assert.equal(sanitizeKnowledgeMetrics({...m,rawBestSimilarity:2}).rawBestSimilarity,undefined);
 assert.equal(sanitizeKnowledgeMetrics({...m,rejectedLowScore:0}).rawBestSimilarity,undefined);
 assert.equal(sanitizeKnowledgeMetrics({...m,rpcRows:100}).rpcRows,undefined);
});
