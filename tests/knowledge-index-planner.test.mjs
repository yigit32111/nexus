import test from "node:test";
import assert from "node:assert/strict";
import {planIndexBatch,INDEX_BATCH_BYTES} from "../lib/core/knowledge-index-planner.ts";
import {passageScope} from "../lib/core/passage-retrieval.ts";
const scope=passageScope(Array.from({length:20},(_,i)=>({id:"doc-"+i,fileName:"file-"+i+".txt",content:"Güneş enerjisi araştırma numarası "+i+"."})));
test("index planner skips known hashes and progresses without duplicate work",()=>{
 const a=planIndexBatch("güneş",scope,[]);
 assert.equal(a.batch.length,8);assert.equal(a.remainingBefore,20);assert.equal(a.remainingAfterSuccess,12);
 const status=a.batch.map(p=>({content_hash:p.hash}));
 const b=planIndexBatch("güneş",scope,status);
 assert.equal(b.indexedBefore,8);assert.equal(b.batch.length,8);
 assert.ok(b.batch.every(p=>!a.batch.some(x=>x.hash===p.hash)));
 const all=scope.map(p=>({content_hash:p.hash}));
 assert.equal(planIndexBatch("güneş",scope,all).batch.length,0);
});
test("planner ignores foreign, invalid and duplicate status rows",()=>{
 const a=planIndexBatch("",scope,[null,{}, {content_hash:"foreign"}, {content_hash:scope[0].hash},{content_hash:scope[0].hash}]);
 assert.equal(a.indexedBefore,1);assert.equal(a.scanned,20);assert.equal(a.remainingBefore,19);
 assert.ok(a.batch.every(p=>p.hash!==scope[0].hash));
});
test("index batch bounds serialized UTF-8 input including multibyte and escape characters",()=>{
 const docs=Array.from({length:10},(_,i)=>({id:"unicode-"+i,fileName:"u"+i+".txt",content:("漢".repeat(460)+'"\\'.repeat(10))+i}));
 const plan=planIndexBatch("",passageScope(docs),[]);
 assert.ok(plan.batch.length>0&&plan.batch.length<8);
 assert.equal(plan.inputBytes,new TextEncoder().encode(JSON.stringify(plan.batch.map(p=>p.content))).byteLength);
 assert.ok(plan.inputBytes<=INDEX_BATCH_BYTES);
});
test("edited passage gets a new hash and is scheduled again",()=>{
 const previous=passageScope([{id:"doc",fileName:"a.txt",content:"Önceki bilgi."}]);
 const current=passageScope([{id:"doc",fileName:"a.txt",content:"Yeni bilgi."}]);
 const plan=planIndexBatch("",current,previous.map(p=>({content_hash:p.hash})));
 assert.equal(plan.indexedBefore,0);assert.equal(plan.batch.length,1);
});
