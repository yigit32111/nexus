import test from "node:test";
import assert from "node:assert/strict";
import {readCatalogResponse} from "../lib/core/catalog-response.ts";

test("catalog reader accepts valid JSON with split UTF-8 bytes",async()=>{
 const expected={data:[{name:"Türkçe"}]};
 const bytes=new TextEncoder().encode(JSON.stringify(expected));
 const body=new ReadableStream({start(c){for(const byte of bytes)c.enqueue(Uint8Array.of(byte));c.close();}});
 assert.deepEqual(await readCatalogResponse(new Response(body),bytes.length),expected);
});
test("oversized content length cancels before parsing",async()=>{
 let cancelled=false;
 const body=new ReadableStream({cancel(){cancelled=true;}});
 await assert.rejects(readCatalogResponse(new Response(body,{headers:{"Content-Length":"1000"}}),20),/CORE_CATALOG/);
 assert.equal(cancelled,true);
 assert.equal(body.locked,false);
});
test("actual body limit applies even when declared size is too small",async()=>{
 let cancelled=false;
 const body=new ReadableStream({start(c){c.enqueue(new TextEncoder().encode("x".repeat(50)));},cancel(){cancelled=true;}});
 await assert.rejects(readCatalogResponse(new Response(body,{headers:{"Content-Length":"1"}}),20),/CORE_CATALOG/);
 assert.equal(cancelled,true);
 assert.equal(body.locked,false);
});
test("malformed shape, invalid encoding and HTTP errors fail closed",async()=>{
 for(const data of ["", "{", "null", "[]", '{"data":null}', '{"data":{}}']){
  await assert.rejects(readCatalogResponse(new Response(data)),/CORE_CATALOG/);
 }
 await assert.rejects(readCatalogResponse(new Response(Uint8Array.of(255))),/CORE_CATALOG/);
 await assert.rejects(readCatalogResponse(new Response("{}",{status:429})),/CORE_CATALOG/);
});

test("oversized catalog fails promptly even when cancellation acknowledgement stalls",{timeout:1000},async()=>{
 let cancelled=false;
 const body=new ReadableStream({start(c){c.enqueue(Uint8Array.of(1,2,3));},cancel(){cancelled=true;return new Promise(()=>{});}});
 await assert.rejects(readCatalogResponse(new Response(body),2),/CORE_CATALOG/);
 assert.equal(cancelled,true);assert.equal(body.locked,false);
});
test("HTTP errors never await a stalled body cancellation",{timeout:1000},async()=>{
 let cancelled=false;
 const body=new ReadableStream({cancel(){cancelled=true;return new Promise(()=>{});}});
 await assert.rejects(readCatalogResponse(new Response(body,{status:503})),/CORE_CATALOG/);
 assert.equal(cancelled,true);
});
test("catalog deadline cancels a pending read and rejects incomplete data",{timeout:1000},async()=>{
 const c=new AbortController();let cancelled=false;
 const body=new ReadableStream({start(s){s.enqueue(new TextEncoder().encode('{"data":['));},cancel(){cancelled=true;return new Promise(()=>{});}});
 const result=readCatalogResponse(new Response(body),1024,c.signal);
 c.abort();
 await assert.rejects(result,/CORE_CATALOG/);
 assert.equal(cancelled,true);assert.equal(body.locked,false);
});
test("already expired catalog rejects even a syntactically valid body",async()=>{
 const c=new AbortController();c.abort();
 await assert.rejects(readCatalogResponse(new Response('{"data":[]}'),1024,c.signal),/CORE_CATALOG/);
});
