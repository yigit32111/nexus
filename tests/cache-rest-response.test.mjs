import test from "node:test";
import assert from "node:assert/strict";
import {readCacheRestResult} from "../lib/core/cache-rest-response.ts";
const signal=()=>new AbortController().signal;
test("optional cache JSON reader handles fragmented UTF-8 and strict result envelope",async()=>{
 const bytes=new TextEncoder().encode(JSON.stringify({result:"Türkçe 😀"}));
 const response=new Response(new ReadableStream({start(c){for(const b of bytes)c.enqueue(Uint8Array.of(b));c.close();}}));
 assert.equal(await readCacheRestResult(response,1024,signal()),"Türkçe 😀");
 for(const value of [{result:"OK",extra:1},{other:"OK"},null,["OK"]])assert.equal(await readCacheRestResult(Response.json(value),1024,signal()),undefined);
});
test("oversize or malformed UTF-8 cache responses cancel unread data",async()=>{
 for(const bytes of [new Uint8Array(20),Uint8Array.of(255)]){
  let cancelled=false;
  const response=new Response(new ReadableStream({start(c){c.enqueue(bytes);},cancel(){cancelled=true;}}));
  assert.equal(await readCacheRestResult(response,16,signal()),undefined);
  assert.equal(cancelled,true);
  assert.equal(response.body.locked,false);
 }
});
test("aborted and rejected cache responses are misses",async()=>{
 const controller=new AbortController();controller.abort();
 assert.equal(await readCacheRestResult(Response.json({result:"OK"}),1024,controller.signal),undefined);
 assert.equal(await readCacheRestResult(new Response("error",{status:503}),1024,signal()),undefined);
});
