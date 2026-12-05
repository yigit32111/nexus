import test from "node:test";
import assert from "node:assert/strict";
import {knowledgeSourceHash,runClaimedKnowledgeJob} from "../lib/core/knowledge-worker.ts";
import {passageScope} from "../lib/core/passage-retrieval.ts";
import {EMBEDDING_MODEL,EMBEDDING_DIMENSIONS} from "../lib/core/embedding-compat.ts";
const doc={id:"fixture-doc",userId:"fixture-owner",gemId:"fixture-gem",fileName:"fixture.txt",content:Array.from({length:12},(_,i)=>"Synthetic sentence "+i+".").join(" ")};
const claim={userId:doc.userId,gemId:doc.gemId,docId:doc.id,sourceHash:knowledgeSourceHash(doc),token:"fixture-token"};
function fixture(){
 const hashes=new Set(),calls={embed:0,write:0,reserve:0,finish:[],sizes:[]};
 const ops={
  consent:async()=>true,load:async()=>doc,
  status:async()=>[...hashes].map(content_hash=>({content_hash})),
  reserve:async()=>{calls.reserve++;return true;},
  embed:async texts=>{calls.embed++;calls.sizes.push(texts.length);return {model:EMBEDDING_MODEL,usage:{cost:0},data:texts.map((_,index)=>({index,embedding:Array(EMBEDDING_DIMENSIONS).fill(0.1)}))};},
  write:async(_claim,batch,vectors)=>{calls.write++;assert.equal(batch.length,vectors.length);batch.forEach(p=>hashes.add(p.hash));return true;},
  finish:async(_claim,completed)=>{calls.finish.push(completed);return true;}
 };
 return {hashes,calls,ops};
}
const run=ops=>runClaimedKnowledgeJob(claim,ops,new AbortController().signal);
test("claimed job indexes bounded batches then verifies all hashes before completion",async()=>{
 const f=fixture(),r=await run(f.ops);
 assert.equal(r.completed,true);assert.equal(r.batches,2);assert.deepEqual(f.calls.sizes,[8,4]);assert.equal(f.hashes.size,12);assert.deepEqual(f.calls.finish,[true]);
 const again=await run(f.ops);assert.equal(again.completed,true);assert.equal(again.batches,0);assert.equal(f.calls.embed,2);
});
test("foreign or changed source and revoked consent stop before external work",async()=>{
 for(const patch of [{load:async()=>({...doc,userId:"other"})},{load:async()=>({...doc,content:"Changed."})},{consent:async()=>false}]){
  const f=fixture(),r=await run({...f.ops,...patch});
  assert.equal(r.completed,false);assert.equal(f.calls.embed,0);assert.equal(f.calls.reserve,0);assert.deepEqual(f.calls.finish,[false]);
 }
});
test("source is rechecked after embedding and before any write",async()=>{
 const f=fixture();let changed=false;
 const r=await run({...f.ops,load:async()=>changed?{...doc,content:"Changed."}:doc,embed:async texts=>{const result=await f.ops.embed(texts);changed=true;return result;}});
 assert.equal(r.completed,false);assert.equal(f.calls.embed,1);assert.equal(f.calls.write,0);assert.deepEqual(f.calls.finish,[false]);
});
test("unknown cost, failed index confirmation or settlement never silently retry",async()=>{
 const a=fixture(),x=await run({...a.ops,embed:async texts=>({...await a.ops.embed(texts),usage:{cost:0.1}})});
 assert.equal(x.completed,false);assert.equal(a.calls.embed,1);assert.equal(a.calls.write,0);
 const b=fixture(),y=await run({...b.ops,status:async()=>[]});
 assert.equal(y.completed,false);assert.equal(b.calls.embed,1);assert.equal(b.calls.write,1);assert.deepEqual(b.calls.finish,[false]);
 const c=fixture(),z=await run({...c.ops,finish:async()=>false});assert.equal(z.completed,false);assert.equal(z.settled,false);
});
test("cancellation stops before embedding and oversized scope is not marked complete",async()=>{
 const f=fixture(),controller=new AbortController();controller.abort();
 const r=await runClaimedKnowledgeJob(claim,f.ops,controller.signal);
 assert.equal(r.completed,false);assert.equal(f.calls.embed,0);
 const large={...doc,content:"Sentence. ".repeat(120)};
 const g=fixture(),s=await runClaimedKnowledgeJob({...claim,sourceHash:knowledgeSourceHash(large)},{...g.ops,load:async()=>large},new AbortController().signal);
 assert.equal(s.completed,false);assert.equal(g.calls.embed,0);
});

test("a previously confirmed index disappearing stops the job rather than re-embedding",async()=>{
 const f=fixture(),prior=passageScope([{id:doc.id,fileName:doc.fileName,content:doc.content}])[0].hash;
 f.hashes.add(prior);
 const status=f.ops.status;let reads=0;
 const result=await run({...f.ops,status:async()=>{if(++reads===2)f.hashes.delete(prior);return status();}});
 assert.equal(result.completed,false);assert.equal(result.reason,"write_unconfirmed");assert.equal(f.calls.embed,1);assert.equal(f.calls.write,1);assert.deepEqual(f.calls.finish,[false]);
});
