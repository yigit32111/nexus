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
