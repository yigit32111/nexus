import test from "node:test";
import assert from "node:assert/strict";
import {createPdfOcrExtractor} from "../lib/core/pdf-ocr.ts";
import {selectPdfContext} from "../lib/core/pdf-context.ts";
const blank=()=>({text:"",pages:[1,2,3].map(number=>({number,text:""})),totalPages:3});
const buffer=Buffer.from("fixture");
test("disabled OCR never calls recognizer",async()=>{
 let calls=0;const f=createPdfOcrExtractor(async()=>blank(),{enabled:false,recognize:async()=>{calls++;return "text";}});
 assert.deepEqual(await f(buffer),blank());assert.equal(calls,0);
});
test("request budget covers only two pages across documents",async()=>{
 let calls=0;const f=createPdfOcrExtractor(async()=>blank(),{enabled:true,recognize:async()=>{calls++;return "OCR text";}});
 const first=await f(buffer),second=await f(buffer);
 assert.equal(calls,2);assert.equal(first.pages.filter(p=>p.ocr).length,2);assert.deepEqual(second,blank());
 const ctx=selectPdfContext([{name:"scan.pdf",...first}],"OCR",0,"free");assert.match(ctx.appendix,/"method":"ocr"/);
});
test("existing text is preserved when OCR fails",async()=>{
 const original={text:"native text",pages:[{number:1,text:"native text"},{number:2,text:""}],totalPages:2};
 const f=createPdfOcrExtractor(async()=>original,{enabled:true,recognize:async()=>{throw Error("unavailable");}});
 assert.deepEqual(await f(buffer),original);
});
test("aborted request does not invoke OCR",async()=>{
 const ac=new AbortController();ac.abort();let calls=0;
 const f=createPdfOcrExtractor(async()=>blank(),{enabled:true,signal:ac.signal,recognize:async()=>{calls++;return "x";}});
 assert.deepEqual(await f(buffer),blank());assert.equal(calls,0);
});
test("OCR output is capped and marked",async()=>{
 const f=createPdfOcrExtractor(async()=>blank(),{enabled:true,recognize:async()=>"a".repeat(20000)});
 const doc=await f(buffer);assert.equal(doc.pages[0].text.length,12000);assert.equal(doc.pages[0].ocr,true);
});

test("OCR failure preserves the exact original flattened text including separators",async()=>{
 const original={text:"native\n\npage separator\n\ntext",pages:[{number:1,text:"native"},{number:2,text:""},{number:3,text:"text"}],totalPages:3};
 const f=createPdfOcrExtractor(async()=>original,{enabled:true,recognize:async()=>{throw Error("unavailable");}});
 assert.deepEqual(await f(buffer),original);
});

test("OCR child environment remains a fixed allowlist",async()=>{
 const {readFile}=await import("node:fs/promises");
 const source=await readFile(new URL("../lib/core/pdf-ocr.ts",import.meta.url),"utf8");
 assert.match(source,/env:\{NODE_ENV:"production",PATH:"\/usr\/bin:\/bin",LANG:"C.UTF-8",OMP_THREAD_LIMIT:"1"\}/);
 assert.doesNotMatch(source,/\.\.\.process\.env/);
});
