import test from "node:test";
import assert from "node:assert/strict";
import {areaStarters} from "../lib/workspace/student-workspace.ts";

test("Chat has conversational actions only, independently of image access",()=>{
 for(const lang of ["tr","en"]){
  const items=areaStarters("chat",lang,true);
  assert.deepEqual(items.map(x=>x.id),["conversation","ideas","language-chat"]);
  assert.ok(items.every(x=>x.action==="draft"));
  assert.deepEqual(items,areaStarters("chat",lang,false));
 }
});
test("Work has student workflows and preserves existing education starters",()=>{
 const items=areaStarters("work","tr",false);
 const ids=items.map(x=>x.id);
 assert.equal(new Set(ids).size,ids.length);
 for(const id of ["pdf","quiz","flashcards","math","plan","presentation","study","research","developer","innovation"])assert.ok(ids.includes(id),id);
 assert.equal(items.find(x=>x.id==="pdf").action,"file");
 assert.ok(!ids.includes("image"));
});
test("Work exposes image generation only for enabled accounts, and localizes instructions",()=>{
 for(const lang of ["tr","en"]){
  const items=areaStarters("work",lang,true);
  assert.equal(items.find(x=>x.id==="image").action,"image");
  assert.ok(items.every(x=>x.prompt.trim()&&x.title.trim()&&x.description.trim()));
 }
 assert.notEqual(areaStarters("work","tr",true)[0].prompt,areaStarters("work","en",true)[0].prompt);
 assert.deepEqual(areaStarters("work","unknown",false),areaStarters("work","tr",false));
});
