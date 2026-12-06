import test from "node:test";
import assert from "node:assert/strict";
import {readSseData} from "../lib/core/sse-data.ts";
test("fragmented valid Turkish and emoji frames decode losslessly",async()=>{
 const bytes=new TextEncoder().encode("data: Türkçe 😀\r\n\ndata: [DONE]\n");
 const body=new ReadableStream({start(c){for(const b of bytes)c.enqueue(Uint8Array.of(b));c.close();}});
 const data=[];for await(const item of readSseData(body))data.push(item);
 assert.deepEqual(data,["Türkçe 😀","[DONE]"]);
});
test("invalid UTF-8 is a transport failure rather than corrupted successful text",async()=>{
 const body=new ReadableStream({start(c){c.enqueue(new TextEncoder().encode("data: partial\n"));c.enqueue(Uint8Array.of(255));c.close();}});
 const data=[];
 await assert.rejects(async()=>{for await(const item of readSseData(body))data.push(item);});
 assert.deepEqual(data,["partial"]);
});

function streamChunks(chunks){
 const encoder=new TextEncoder();
 return new ReadableStream({start(c){for(const chunk of chunks)c.enqueue(encoder.encode(chunk));c.close();}});
}
async function collect(body,max){
 const out=[];for await(const item of readSseData(body,max))out.push(item);return out;
}
test("coalesced lines, ignored fields, split boundaries and final unterminated payload retain ordering",async()=>{
 const lines=Array.from({length:2000},(_,i)=>"data: "+i+"\n").join("");
 const out=await collect(streamChunks(["data: first", "\n: comment\n",lines+"data: par","tial\r","\ndata: last"]),32);
 assert.deepEqual(out,["first",...Array.from({length:2000},(_,i)=>String(i)),"partial","last"]);
});
test("line limit applies to each complete or fragmented line, not combined chunk length",async()=>{
 assert.deepEqual(await collect(streamChunks(["data: a\ndata: b\ndata: c\n"]),7),["a","b","c"]);
 for(const chunks of [["data: a\ndata: too long\n"],["data: ","too long"],["data: ","too long\n"]]){
  const seen=[];
  await assert.rejects(async()=>{for await(const item of readSseData(streamChunks(chunks),7))seen.push(item);},/SSE_FRAME_LIMIT/);
  assert.deepEqual(seen,chunks[0].startsWith("data: a")?["a"]:[]);
 }
});
test("breaking after first event cancels the reader and releases its lock",async()=>{
 let cancelled=false;
 const body=new ReadableStream({start(c){c.enqueue(new TextEncoder().encode("data: first\ndata: second\n"));},cancel(){cancelled=true;}});
 for await(const item of readSseData(body)){assert.equal(item,"first");break;}
 assert.equal(cancelled,true);
 assert.equal(body.locked,false);
});
