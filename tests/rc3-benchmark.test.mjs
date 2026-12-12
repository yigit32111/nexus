import test from "node:test";
import assert from "node:assert/strict";
import {cases} from "../scripts/rc3-quality-cases.mjs";
test("RC3 benchmark has 108 distinct tasks and criteria across twelve domains",()=>{
 assert.equal(cases.length,108);
 for(const key of ["id","prompt"])assert.equal(new Set(cases.map(c=>c[key])).size,cases.length);
 assert.equal(new Set(cases.map(c=>c.category)).size,12);
 for(const c of cases){
  assert.ok(c.criterion.trim()&&c.prompt.trim()&&c.task);
  if(c.category==="follow")assert.ok(c.context);
  if(c.category==="long")assert.ok(c.prompt.length>6000);
 }
});
