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

import {routingTask} from "../lib/core/plans.ts";

test("the offline route matches each reference task including long contexts",()=>{
 for(const {id,prompt,task,context} of cases){
  const tokens=Math.ceil((prompt.length+(context?.length||0))/3)+100;
  assert.equal(routingTask(prompt,0,tokens),task,id);
 }
});
test("Turkish inference requires multiple premises and preserves task precedence",()=>{
 assert.equal(routingTask("Deniz Ece’den önce, Ece Mert’ten sonra. İlk kim?",0),"reasoning");
 assert.equal(routingTask("Her kedi canlı. Bazı canlılar uçar. Hangi sonuç kesin?",0),"reasoning");
 assert.equal(routingTask("Her sabah mutlaka kahve içerim.",0),"chat");
 assert.equal(routingTask("Dünden önce en son kim geldi?",0),"chat");
 assert.equal(routingTask("Ali Ece'den önce, Ece Can'dan önce. İlk kim? Python kodu yaz.",0),"code");
});
