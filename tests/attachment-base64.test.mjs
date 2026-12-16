import test from "node:test";
import assert from "node:assert/strict";
import {decodedBase64Length,isCanonicalBase64} from "../lib/core/attachment-base64.ts";
import {prepareChatAttachments} from "../lib/core/chat-attachments.ts";
import {readFileSync} from "node:fs";
test("decoded size matches Buffer for padded and legacy unpadded inputs",()=>{
 for(let n=1;n<129;n++)for(let padding=0;padding<3;padding++){
  const value="A".repeat(n)+"=".repeat(padding);
  assert.equal(decodedBase64Length(value),Buffer.from(value,"base64").length,value);
 }
});
test("canonical fast path is equivalent to Buffer normalization",()=>{
 for(let n=1;n<65;n++){
  const value=Buffer.from(Array.from({length:n},(_,i)=>(i*73+n)%256)).toString("base64");
  assert.equal(isCanonicalBase64(value,n),true);
 }
 for(const value of ["AB==","AAB=","AAA","AA","AAAA=","AAAA==","AAAAA"]){
  const bytes=Buffer.from(value,"base64");
  assert.equal(isCanonicalBase64(value,bytes.length),bytes.toString("base64")===value,value);
 }
});
test("oversized or unsupported attachments reject before parser and buffer allocation",async()=>{
 const file=(type,encoded)=>({name:"fixture",type,dataUrl:"data:"+type+";base64,"+encoded});
 const never=async()=>assert.fail("parser called");
 const huge="A".repeat(Math.ceil((8*1024*1024+1)*4/3));
 const r=await prepareChatAttachments([file("application/pdf",huge)],never);
 assert.deepEqual(r,{ok:false,status:413,error:"PDF dosyaları en fazla 8 MB olabilir."});
 const other=await prepareChatAttachments([file("text/plain", "A".repeat(Math.ceil((2*1024*1024+1)*4/3)))],never);
 assert.equal(other.status,413);
 assert.equal((await prepareChatAttachments([file("unknown/type","AAAA")],never)).status,400);
 const source=readFileSync(new URL("../lib/core/chat-attachments.ts",import.meta.url),"utf8");
 assert.ok(source.indexOf("decodedBytes>MAX_PDF_SIZE")<source.indexOf('Buffer.from(encoded, "base64")'));
});
test("valid image and noncanonical padding retain identical provider payloads",async()=>{
 const bytes=Buffer.from([255,216,255,0]);
 const canonical=bytes.toString("base64");
 const noncanonical=canonical.slice(0,-3)+"B==";
 for(const value of [canonical,noncanonical,canonical.replace(/=+$/,"")]){
  const file={name:"fixture.jpg",type:"image/jpeg",dataUrl:"data:image/jpeg;base64,"+value};
  const r=await prepareChatAttachments([file],async()=>assert.fail("parser called"));
  assert.equal(r.ok,true);
  assert.equal(r.imageParts[0].image_url.url,"data:image/jpeg;base64,"+canonical);
 }
});
