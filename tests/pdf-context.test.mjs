import test from "node:test";
import assert from "node:assert/strict";
import {selectPdfContext} from "../lib/core/pdf-context.ts";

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
