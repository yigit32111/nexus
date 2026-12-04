import test from "node:test";
import assert from "node:assert/strict";
import {readCanvasDraft,writeCanvasDraft,validateCanvasDraft} from "../lib/workspace/canvas-draft.ts";
import {initializeCanvasVersions,saveCanvasVersion} from "../lib/workspace/canvas-versions.ts";
function storage(){
 const map=new Map();
 return {map,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
}
const initial=()=>initializeCanvasVersions({title:"test.txt",language:"text",content:"ilk"},"first",1);
test("reload retains saved versions and unsaved editor changes for one account",()=>{
 const s=storage();
 const saved=saveCanvasVersion({...initial(),content:"ikinci"},"second",2).doc;
 const draft={...saved,content:"henüz kaydedilmedi"};
 assert.equal(writeCanvasDraft(s,"account-a",draft),true);
 assert.deepEqual(readCanvasDraft(s,"account-a"),draft);
 assert.equal(readCanvasDraft(s,"account-b"),null);
});
test("copied or malformed envelopes cannot restore another account's draft",()=>{
 const s=storage();
 writeCanvasDraft(s,"account-a",initial());
 const raw=s.map.get("nexus_canvas_draft_v1_account-a");
 s.map.set("nexus_canvas_draft_v1_account-b",raw);
 assert.equal(readCanvasDraft(s,"account-b"),null);
 s.map.set("nexus_canvas_draft_v1_account-a","{");
 assert.equal(readCanvasDraft(s,"account-a"),null);
});
test("invalid history and over-budget drafts do not replace last recoverable draft",()=>{
 const s=storage(),a=initial();
 assert.equal(writeCanvasDraft(s,"a",a),true);
 assert.equal(writeCanvasDraft(s,"a",{...a,activeVersionIndex:9}),false);
 assert.equal(writeCanvasDraft(s,"a",{...a,content:"ş".repeat(300000)}),false);
 assert.deepEqual(readCanvasDraft(s,"a"),a);
 assert.equal(validateCanvasDraft({...a,versions:[...a.versions,...a.versions]}),null);
});
test("explicit close removes only the selected account's draft",()=>{
 const s=storage();
 writeCanvasDraft(s,"a",initial());writeCanvasDraft(s,"b",initial());
 assert.equal(writeCanvasDraft(s,"a",null),true);
 assert.equal(readCanvasDraft(s,"a"),null);
 assert.deepEqual(readCanvasDraft(s,"b"),initial());
 const broken={getItem(){throw Error("blocked")},setItem(){throw Error("quota")},removeItem(){throw Error("blocked")}};
 assert.equal(readCanvasDraft(broken,"a"),null);
 assert.equal(writeCanvasDraft(broken,"a",initial()),false);
 assert.equal(writeCanvasDraft(broken,"a",null),false);
});
