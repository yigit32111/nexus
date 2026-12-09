import test from "node:test";
import assert from "node:assert/strict";
import {generateWithPersistence} from "../lib/providers/image-persistence-flow.ts";
import {MAX_STORED_IMAGE_BYTES} from "../lib/providers/image-assets.ts";
const id="00000000-0000-4000-8000-000000000001",bytes=Uint8Array.from([255,216,255,0,255,217]);
const signal=()=>new AbortController().signal;
function fixture(overrides={}){
 const calls=[];
 const ops={
  reserve:async(a,n)=>{calls.push("reserve");assert.equal(a,id);assert.equal(n,MAX_STORED_IMAGE_BYTES);return true;},
  upload:async(a,b)=>{calls.push("upload");assert.equal(a,id);assert.deepEqual(b,bytes);return true;},
  commit:async(a,n)=>{calls.push("commit");assert.equal(a,id);assert.equal(n,bytes.length);return true;},
  releaseUnused:async()=>{calls.push("release");return true;},
  ...overrides
 };
 const generate=async()=>{calls.push("generate");return {ok:true,bytes};};
 return {calls,ops,generate};
}
test("storage reservation precedes one generation and committed upload",async()=>{
 const f=fixture();const r=await generateWithPersistence(id,f.ops,f.generate,signal());
 assert.equal(r.assetId,id);assert.equal(r.storage,"saved");
 assert.deepEqual(f.calls,["reserve","generate","upload","commit"]);
});
test("disabled storage or denied quota preserves a single ephemeral generation",async()=>{
 const f=fixture();const r=await generateWithPersistence(undefined,undefined,f.generate,signal());
 assert.equal(r.storage,"disabled");assert.deepEqual(f.calls,["generate"]);
 const g=fixture({reserve:async()=>false});const denied=await generateWithPersistence(id,g.ops,g.generate,signal());
 assert.equal(denied.storage,"unavailable");assert.deepEqual(g.calls,["generate"]);
});
test("failed generation releases unused hold, without a second attempt",async()=>{
 const f=fixture();const r=await generateWithPersistence(id,f.ops,async()=>{f.calls.push("generate");return {ok:false};},signal());
 assert.equal(r.storage,"unavailable");assert.deepEqual(f.calls,["reserve","generate","release"]);
 const g=fixture();await assert.rejects(generateWithPersistence(id,g.ops,async()=>{g.calls.push("generate");throw Error("network");},signal()),/network/);
 assert.deepEqual(g.calls,["reserve","generate","release"]);
});
test("ambiguous upload or commit retains hold and returns ephemeral bytes",async()=>{
 for(const stage of ["upload","commit"]){
  const f=fixture({[stage]:async()=>{throw Error("unknown outcome");}});
  const r=await generateWithPersistence(id,f.ops,f.generate,signal());
  assert.equal(r.storage,"unresolved");assert.equal(r.assetId,undefined);assert.equal(r.result.bytes,bytes);
  assert.equal(f.calls.filter(x=>x==="generate").length,1);
  assert.equal(f.calls.includes("release"),false);
 }
});
test("aborted before generation does not call provider or upload",async()=>{
 const c=new AbortController();const f=fixture({reserve:async()=>{c.abort();return true;}});
 await assert.rejects(generateWithPersistence(id,f.ops,f.generate,c.signal));
 assert.deepEqual(f.calls,["release"]);
});
