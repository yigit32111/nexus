import test from "node:test";
import assert from "node:assert/strict";
import {WorkGate,WorkCapacityError} from "../lib/core/work-gate.ts";
import {prepareChatAttachments} from "../lib/core/chat-attachments.ts";
import {readFileSync} from "node:fs";
test("document gate accepts two concurrent tasks and rejects further work without starting it",async()=>{
 const gate=new WorkGate(2);
 let release;
 const pending=new Promise(resolve=>{release=resolve;});
 const a=gate.run(()=>pending),b=gate.run(()=>pending);
 let started=false;
 await assert.rejects(gate.run(()=>{started=true;}),WorkCapacityError);
 assert.equal(started,false);
 release("done");
 assert.deepEqual(await Promise.all([a,b]),["done","done"]);
 assert.equal(await gate.run(()=>42),42);
});
test("document gate releases capacity when parsing fails",async()=>{
 const gate=new WorkGate(1);
 await assert.rejects(gate.run(async()=>{throw Error("fixture failure");}),/fixture failure/);
 assert.equal(await gate.run(()=>true),true);
 assert.throws(()=>new WorkGate(0),RangeError);
});
test("chat attachment processing distinguishes overload from unreadable PDF",async()=>{
 const file={name:"test.pdf",type:"application/pdf",dataUrl:"data:application/pdf;base64,"+Buffer.from("%PDF-1.7 fixture").toString("base64")};
 const busy=await prepareChatAttachments([file],async()=>{throw new WorkCapacityError();});
 assert.equal(busy.ok,false);assert.equal(busy.status,503);
 const good=await prepareChatAttachments([file],async()=>"example text");
 assert.equal(good.ok,true);assert.deepEqual(good.pdfs,[{name:"test.pdf",text:"example text"}]);
});
test("both PDF ingestion routes preserve shared parser limit and cleanup",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const pdf=read("lib/core/pdf-text.ts");
 assert.match(pdf,/new WorkGate\(2\)/);
 assert.match(pdf,/finally\s*\{\s*await parser.destroy\(\)/);
 assert.ok(read("app/api/gems/docs/route.ts").includes("error instanceof WorkCapacityError"));
 assert.ok(read("lib/chat/server/context.ts").includes("createPdfOcrExtractor(extractPdfPages"));
});

test("chat attachment retains structured physical page metadata",async()=>{
 const file={name:"test.pdf",type:"application/pdf",dataUrl:"data:application/pdf;base64,"+Buffer.from("%PDF-1.7 fixture").toString("base64")};
 const extracted={text:"example",pages:[{number:3,text:"example"}],totalPages:5};
 const result=await prepareChatAttachments([file],async()=>extracted);
 assert.equal(result.ok,true);assert.deepEqual(result.pdfs,[{name:"test.pdf",...extracted,attachmentNumber:1}]);
});

test("structured PDF tracks actual mixed-attachment position",async()=>{
 const txt={name:"a.txt",type:"text/plain",dataUrl:"data:text/plain;base64,YQ=="};
 const pdf={name:"b.pdf",type:"application/pdf",dataUrl:"data:application/pdf;base64,"+Buffer.from("%PDF-1.7 fixture").toString("base64")};
 const result=await prepareChatAttachments([txt,pdf],async()=>({text:"b",pages:[{number:1,text:"b"}],totalPages:1}));
 assert.equal(result.ok,true);assert.equal(result.pdfs[0].attachmentNumber,2);
});
