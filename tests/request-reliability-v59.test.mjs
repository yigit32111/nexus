import test from "node:test";
import assert from "node:assert/strict";
import {readJsonLimited} from "../lib/core/request-guard.ts";
const headers={"content-type":"application/json"};
test("stalled body is canceled at the read deadline",async()=>{
 let canceled=false;
 const body=new ReadableStream({start(){},cancel(){canceled=true;}});
 const req=new Request("https://example.com",{method:"POST",headers,body,duplex:"half"});
 const result=await readJsonLimited(req,100,20);
 assert.equal(result.ok,false);assert.equal(result.status,408);assert.equal(canceled,true);
});
test("invalid declared lengths and cross-origin requests fail closed",async()=>{
 for(const length of ["-1","1.5","1e2","999999999999999999999999"]){
  const req=new Request("https://example.com",{method:"POST",headers:{...headers,"content-length":length},body:"{}"});
  assert.equal((await readJsonLimited(req,100)).status,400);
 }
 const req=new Request("https://example.com",{method:"POST",headers:{...headers,"sec-fetch-site":"cross-site"},body:"{}"});
 assert.equal((await readJsonLimited(req,100)).status,403);
});
test("cancelled request cannot parse a partial JSON payload",async()=>{
 const controller=new AbortController();
 const body=new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('{"x":1}'));}});
 const req=new Request("https://example.com",{method:"POST",headers,body,duplex:"half",signal:controller.signal});
 const result=readJsonLimited(req,100);
 controller.abort();
 assert.equal((await result).ok,false);
});
