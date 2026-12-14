import test from "node:test";
import assert from "node:assert/strict";
import {educationStarterCopy} from "../lib/workspace/education-starters.ts";

test("education starters expose four unique paths in both languages",()=>{
  for(const lang of ["tr","en"]){
    const modes=educationStarterCopy(lang);
    assert.deepEqual(modes.map(x=>x.id),["study","research","developer","innovation"]);
    for(const mode of modes){
      assert.ok(mode.title.trim());
      assert.ok(mode.description.trim());
      assert.ok(mode.prompt.trim().length>80);
    }
  }
});
test("education prompts are localized with a Turkish fallback",()=>{
  const tr=educationStarterCopy("tr"),en=educationStarterCopy("en");
  assert.deepEqual(educationStarterCopy("unknown"),tr);
  for(let i=0;i<tr.length;i++){
    assert.notEqual(tr[i].prompt,en[i].prompt);
    assert.notEqual(tr[i].description,en[i].description);
  }
});
