import test from "node:test";
import assert from "node:assert/strict";
import {csvPreview} from "../lib/core/csv-preview.ts";
import {prepareChatAttachments} from "../lib/core/chat-attachments.ts";

test("CSV preserves quoted delimiters, multiline fields and escaped quotes",()=>{
 const result=csvPreview(Buffer.from('name,note\r\nAli,"a,b"\r\nAyşe,"line\n""quoted"""\r\n'));
 assert.match(result,/Toplam kayıt \(başlık varsa dahil\): 3/);
 assert.match(result,/Farklı sütun sayılı kayıt: 0/);
 assert.ok(result.includes(JSON.stringify(["Ayşe",'line\n"quoted"'])));
});
test("semicolon delimiter and irregular rows are reported",()=>{
 const result=csvPreview(Buffer.from("\ufeffad;değer\r\nA;3,5\r\nB"));
 assert.match(result,/Ayraç: ;/);assert.match(result,/Farklı sütun sayılı kayıt: 1/);
});
test("large CSV exposes real record count but limits complete preview records",()=>{
 const result=csvPreview(Buffer.from("name,value\n"+Array.from({length:500},(_,i)=>"row"+i+","+"a".repeat(80)).join("\n")));
 assert.match(result,/Toplam kayıt \(başlık varsa dahil\): 501/);
 assert.match(result,/Yalnızca ilk kayıtlar/);assert.ok(result.length<8500);
});
test("malformed CSV and invalid UTF-8 fail closed",()=>{
 assert.throws(()=>csvPreview(Buffer.from('x,"unclosed')));
 assert.throws(()=>csvPreview(Uint8Array.of(255)));
 assert.throws(()=>csvPreview(Buffer.from("a\0b")));
 assert.throws(()=>csvPreview(Buffer.from(Array(514).fill("x").join(","))));
});
test("chat accepts CSV without evaluating formulas",async()=>{
 const type="text/csv", file={name:"data.csv",type,dataUrl:"data:"+type+";base64,"+Buffer.from("name,value\nx,=1+2").toString("base64")};
 const result=await prepareChatAttachments([file],async()=>{throw Error("unexpected PDF");});
 assert.equal(result.ok,true);assert.ok(result.extractedTexts[0].includes("=1+2"));assert.deepEqual(result.pdfs,[]);
 const bad=await prepareChatAttachments([{...file,dataUrl:"data:"+type+";base64,"+Buffer.from('x,"').toString("base64")}],async()=>"");
 assert.equal(bad.ok,false);assert.equal(bad.status,422);
});
