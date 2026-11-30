import test from "node:test";
import assert from "node:assert/strict";
import {EMBEDDING_MODEL,parsePersistentEmbeddings} from "../lib/core/embedding-compat.ts";
import {sanitizeKnowledgeMetrics,newKnowledgeMetrics} from "../lib/core/knowledge-metrics.ts";
const vec=n=>Array.from({length:n},(_,i)=>(i%21-10)/100);
const payload=(embedding=vec(1024),model=EMBEDDING_MODEL,cost=0)=>({model,usage:{cost},data:[{index:0,embedding}]});
test("native 1024-dimensional response is preserved",()=>{
 const v=vec(1024);assert.deepEqual(parsePersistentEmbeddings(payload(v),1),{ok:true,vectors:[v],dimensions:1024,truncated:false});
});
test("documented 2048-dimensional output truncates to the same first 1024 coordinates",()=>{
 const v=vec(2048);
 assert.deepEqual(parsePersistentEmbeddings(payload(v),1),{ok:true,vectors:[v.slice(0,1024)],dimensions:2048,truncated:true});
});
test("exact unqualified model identity is compatible only at explicitly zero cost",()=>{
 assert.equal(parsePersistentEmbeddings(payload(vec(2048),"nvidia/nemotron-3.5-embed-1b"),1).ok,true);
 for(const cost of [0.01,"0",null,undefined,NaN]) {
  const p=payload();p.usage={cost};
  assert.equal(parsePersistentEmbeddings(p,1).reason,"embedding_cost");
 }
 assert.equal(parsePersistentEmbeddings(payload(vec(1024),"nvidia/nemotron-3-embed-1b:free"),1).reason,"embedding_model");
});
test("rejects unknown dimensions, mixed batches, duplicate indexes and invalid coordinates",()=>{
 assert.deepEqual(parsePersistentEmbeddings(payload(vec(1536)),1),{ok:false,reason:"embedding_dimensions",dimensions:1536});
 const p=payload();p.data.push({index:1,embedding:vec(2048)});
 assert.equal(parsePersistentEmbeddings(p,2).reason,"embedding_dimensions");
 p.data[1]={index:0,embedding:vec(1024)};
 assert.equal(parsePersistentEmbeddings(p,2).reason,"embedding_shape");
 for(const value of [Infinity,NaN,"0.1",101]){const v=vec(2048);v[2047]=value;assert.equal(parsePersistentEmbeddings(payload(v),1).reason,"embedding_values");}
 assert.equal(parsePersistentEmbeddings(payload([...Array(1024).fill(0),...vec(1024)]),1).reason,"embedding_values");
 assert.equal(parsePersistentEmbeddings(payload(Array(1024).fill(1e-100)),1).reason,"embedding_values");
});
test("preserves input order and validates all documents",()=>{
 const a=vec(2048),b=a.map(x=>-x);const p=payload();p.data=[{index:1,embedding:b},{index:0,embedding:a}];
 assert.deepEqual(parsePersistentEmbeddings(p,2).vectors,[a.slice(0,1024),b.slice(0,1024)]);
});
test("telemetry accepts only bounded dimensions and known failure reasons",()=>{
 const m=newKnowledgeMetrics(1);m.vectorStatus="fallback";m.reason="embedding_dimensions";
 m.queryEmbeddingDimensions=2048;m.documentEmbeddingDimensions=9000;m.embeddingTruncated=true;
 const out=sanitizeKnowledgeMetrics(m);
 assert.equal(out.reason,"embedding_dimensions");assert.equal(out.queryEmbeddingDimensions,2048);
 assert.equal(out.documentEmbeddingDimensions,undefined);assert.equal(out.embeddingTruncated,true);
});
