import test from "node:test";
import assert from "node:assert/strict";
import {canvasDownloadName} from "../lib/workspace/canvas-download.ts";
test("canvas downloads retain meaningful Turkish titles and supported extensions",()=>{
 assert.equal(canvasDownloadName("Proje taslağı","markdown"),"Proje taslağı.md");
 assert.equal(canvasDownloadName("Örnek.TSX","react"),"Örnek.tsx");
 assert.equal(canvasDownloadName("","python"),"nexus-canvas.py");
 assert.equal(canvasDownloadName("notlar","unknown"),"notlar.txt");
});
test("canvas filenames exclude filesystem separators, controls and reserved names",()=>{
 for(const name of ["../a\\b","x\u0000\u202e.html","CON","NUL.txt","COM1.other","x:?.txt"]){
  const result=canvasDownloadName(name,"text");
  assert.doesNotMatch(result,/[\u0000-\u001f\u202e<>:"/\\|?*]/u);
  assert.doesNotMatch(result,/^(?:con|nul|com1)(?:\.|$)/i);
  assert.doesNotMatch(result,/^\./);
 }
 assert.equal(canvasDownloadName("test","__proto__"),"test.txt");
 assert.equal(canvasDownloadName("test","../../js"),"test.txt");
 assert.equal(canvasDownloadName("x".repeat(512),"html").length,85);
});
