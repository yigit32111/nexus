import test from "node:test";
import assert from "node:assert/strict";
import {selectPdfContext} from "../lib/core/pdf-context.ts";
import {pdfContextNotice} from "../lib/chat/pdf-context-notice.ts";

const doc=(name,word,count=90)=>({name,text:Array.from({length:count},(_,i)=>word+" "+i+" "+"x".repeat(820)).join("\n\n")});
test("long equally relevant PDFs share the available context",()=>{
 const result=selectPdfContext([doc("a.pdf","alpha"),doc("b.pdf","beta")],"özetle",0,"free");
 assert.equal(result.documentCoverage.length,2);
 const [a,b]=result.documentCoverage;
 assert.ok(a.selectedBlocks>0&&b.selectedBlocks>0);
 assert.ok(Math.abs(a.selectedBlocks-b.selectedBlocks)<=1);
 assert.equal(a.selectedBlocks+b.selectedBlocks,result.selectedBlocks);
 assert.ok(result.selectedBlocks<result.totalBlocks);
 assert.match(result.appendix,/a\.pdf/);assert.match(result.appendix,/b\.pdf/);
 assert.ok(Buffer.byteLength(JSON.stringify(result.appendix))-2<=35000);
});
test("specific question still prioritizes matching blocks after document coverage",()=>{
 const result=selectPdfContext([doc("a.pdf","alpha"),doc("b.pdf","mercury")],"mercury",0,"free");
 const [a,b]=result.documentCoverage;
 assert.equal(a.selectedBlocks,1);assert.ok(b.selectedBlocks>1);
 assert.ok(Buffer.byteLength(JSON.stringify(result.appendix))-2<=35000);
});
test("very small budget prioritizes a matching document and reports omissions",()=>{
 const result=selectPdfContext([doc("a.pdf","alpha"),doc("b.pdf","mercury")],"mercury",41500,"free");
 assert.equal(result.documentCoverage[0].selectedBlocks,0);
 assert.equal(result.documentCoverage[1].selectedBlocks,1);
 assert.equal(result.selectedBlocks,1);
 assert.equal(result.overBudget,false);
 assert.ok(Buffer.byteLength(JSON.stringify(result.appendix))-2<=1452);
});
test("empty and over-budget files never invent coverage",()=>{
 const result=selectPdfContext([{name:"empty.pdf",text:"  "},doc("a.pdf","alpha")],"özetle",45000,"free");
 assert.deepEqual(result.documentCoverage,[{totalBlocks:0,selectedBlocks:0},{totalBlocks:90,selectedBlocks:0}]);
 assert.equal(result.appendix,"");assert.equal(result.overBudget,true);
});

test("references preserve physical page numbers without crossing page boundaries",()=>{
 const result=selectPdfContext([{name:"a.pdf",text:"flattened",pages:[{number:1,text:"first page"},{number:3,text:"mercury evidence"}],totalPages:4}],"mercury",0,"free");
 assert.match(result.appendix,/"file":1,"page":3/);
 assert.match(result.appendix,/"file":1,"page":1/);
 assert.doesNotMatch(result.appendix,/"page":2/);
 assert.doesNotMatch(result.appendix,/flattened/);
 assert.deepEqual(result.pageCoverage,[{totalPages:4,parsedPages:2,selectedPages:2}]);
});
test("legacy text never fabricates a page number",()=>{
 const result=selectPdfContext([{name:"a.pdf",text:"legacy text"}],"legacy",0,"free");
 assert.doesNotMatch(result.appendix,/"page":/);
 assert.deepEqual(result.pageCoverage,[{totalPages:null,parsedPages:null,selectedPages:0}]);
});
test("page metadata does not bypass input byte limits",()=>{
 const result=selectPdfContext([{name:"a.pdf",text:"",pages:[{number:1,text:"a".repeat(300001)},{number:2,text:"secretmarker"}],totalPages:2}],"secretmarker",0,"free");
 assert.equal(result.limitedExtraction,true);
 assert.doesNotMatch(result.appendix,/secretmarker/);
 assert.ok(Buffer.byteLength(JSON.stringify(result.appendix))-2<=35000);
});

test("mixed attachment citations use the real upload position",()=>{
 const result=selectPdfContext([{name:"b.pdf",attachmentNumber:3,text:"evidence",pages:[{number:2,text:"evidence"}],totalPages:2}],"evidence",0,"free");
 assert.match(result.appendix,/"file":3,"page":2/);
});

test("empty PDF path preserves both plan budget boundaries",()=>{
 for(const [plan,limit] of [["free",45000],["pro",90000]]){
  assert.deepEqual(selectPdfContext([],"unrelated long query",limit-2048,plan),{appendix:"",selectedBlocks:0,totalBlocks:0,documentCoverage:[],pageCoverage:[],limitedExtraction:false,overBudget:false});
  assert.equal(selectPdfContext([],"query",limit-2047,plan).overBudget,true);
 }
});
test("multiple blocks on one page count once, PDF notice includes only coverage",()=>{
 const docs=[{name:"private-name.pdf",attachmentNumber:2,text:"",totalPages:3,pages:[{number:1,text:"private content alpha\n\nsecond paragraph",ocr:true},{number:2,text:"  "},{number:3,text:"third paragraph"}]}];
 const result=selectPdfContext(docs,"alpha",0,"free");
 assert.equal(result.totalBlocks,3);
 assert.equal(result.selectedBlocks,3);
 assert.deepEqual(result.pageCoverage,[{totalPages:3,parsedPages:3,selectedPages:2}]);
 const notice=decodeURIComponent(pdfContextNotice(docs,result,50));
 assert.equal(notice,"Her PDF’nin ilk 50 sayfasına kadar bakıldı. 3 metin bloğundan 3 tanesi modele gönderildi. #2: 3/3 sayfa okundu, 2 sayfadan alıntı seçildi. OCR: 1 sayfa; metin çıkarılamayan 1 sayfa.");
 assert.doesNotMatch(notice,/private-name|private content/);
});
test("legacy empty PDF notice does not invent page coverage",()=>{
 const docs=[{name:"empty.pdf",text:""}];
 const result=selectPdfContext(docs,"query",0,"free");
 assert.match(decodeURIComponent(pdfContextNotice(docs,result,50)),/PDF’de okunabilir metin bulunamadı\. #1: \?\/\? sayfa okundu, 0 sayfadan alıntı seçildi/);
});
