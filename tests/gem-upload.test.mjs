import test from "node:test";
import assert from "node:assert/strict";
import {MAX_GEM_BYTES,readGemUpload} from "../lib/core/gem-upload.ts";
const upload=(body,extra={})=>readGemUpload(new Request("http://localhost/api/gems/docs",{
 method:"POST",body,headers:{"content-type":"text/plain","x-nexus-gem":"atlas","x-nexus-filename":encodeURIComponent("Özet.md"),"x-nexus-knowledge-account":"one",...extra}
}),"one");
test("Gem bytes preserve the full eight MiB without JSON expansion",async()=>{
 const result=await upload(Buffer.alloc(MAX_GEM_BYTES,65));
 assert.ok(result.ok);assert.equal(result.fileName,"Özet.md");assert.equal(result.buffer.length,MAX_GEM_BYTES);
 assert.equal((await upload(Buffer.alloc(MAX_GEM_BYTES+1,65))).status,413);
});
test("raw uploads reject changed accounts, invalid files and foreign requests",async()=>{
 for(const [headers,status] of [[{"x-nexus-knowledge-account":"two"},409],[{"x-nexus-knowledge-account":""},409],[{"sec-fetch-site":"cross-site"},403],[{"x-nexus-filename":"%XX"},400],[{"content-type":"application/pdf"},400]]){
  assert.equal((await upload("text",headers)).status,status);
 }
 assert.equal((await upload(Buffer.from([0,3]))).status,400);
});
test("legacy JSON carries the same text, type and size checks",async()=>{
 const legacy=type=>readGemUpload(new Request("http://localhost/api/gems/docs",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({gemId:"x",fileName:"x.txt",dataUrl:"data:text/plain;base64,SGk=",fileType:type})}),"one");
 assert.equal((await legacy("text/plain")).buffer.toString(),"Hi");
 assert.equal((await legacy("application/pdf")).status,400);
});
