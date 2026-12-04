import test from "node:test";
import assert from "node:assert/strict";
import {initializeCanvasVersions,canvasHasUnsavedChanges,saveCanvasVersion,switchCanvasVersion,MAX_CANVAS_VERSIONS,MAX_CANVAS_VERSION_BYTES} from "../lib/workspace/canvas-versions.ts";
const doc=()=>initializeCanvasVersions({title:"a.txt",language:"text",content:"first"},"a",1);
test("initial content has a stable first version and edits are detected",()=>{
 const a=doc();
 assert.equal(a.versions[0].content,"first");
 assert.equal(canvasHasUnsavedChanges(a),false);
 assert.equal(canvasHasUnsavedChanges({...a,content:"second"}),true);
 assert.equal(saveCanvasVersion(a,"b").status,"unchanged");
});
test("saving preserves original versions and restores chosen content",()=>{
 const a={...doc(),content:"second"};
 const saved=saveCanvasVersion(a,"b",2);
 assert.equal(saved.status,"saved");
 assert.equal(saved.doc.versions.length,2);
 assert.equal(saved.version.label,"v2");
 assert.equal(switchCanvasVersion(saved.doc,0).content,"first");
 assert.equal(a.versions.length,1);
});
test("unsaved edits are not discarded without consent",()=>{
 const saved=saveCanvasVersion({...doc(),content:"second"},"b").doc;
 const draft={...saved,content:"third"};
 assert.equal(switchCanvasVersion(draft,0),draft);
 assert.equal(switchCanvasVersion(draft,0,true).content,"first");
 assert.equal(switchCanvasVersion(draft,99,true),draft);
 assert.equal(switchCanvasVersion(draft,0.5,true),draft);
});
test("version count and UTF-8 payload budgets never evict prior versions",()=>{
 let a=doc();
 for(let i=1;i<MAX_CANVAS_VERSIONS;i++){
  a=saveCanvasVersion({...a,content:"revision "+i},"v"+i).doc;
 }
 const full={...a,content:"new draft"};
 assert.equal(saveCanvasVersion(full,"overflow").status,"limit");
 assert.equal(saveCanvasVersion(full,"overflow").doc,full);
 const big={...doc(),content:"ş".repeat(MAX_CANVAS_VERSION_BYTES/2)};
 assert.equal(saveCanvasVersion(big,"large").status,"limit");
 assert.equal(big.content.length,MAX_CANVAS_VERSION_BYTES/2);
});
