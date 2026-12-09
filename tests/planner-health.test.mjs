import test from "node:test";
import assert from "node:assert/strict";
import {PlannerHealth} from "../lib/core/planner-health.ts";
import {ModelHealth} from "../lib/core/model-health.ts";
test("planner timeout excludes only the planner model temporarily",()=>{
 const p=new PlannerHealth(),a=new ModelHealth();
 p.observe("fixture/model",{decision:null,reason:"timeout",latencyMs:2500},1000);
 assert.equal(p.available("fixture/model",1001),false);
 assert.equal(a.available("fixture/model",1001),true);
 assert.equal(p.available("fixture/model",61000),true);
 assert.equal(p.available("fixture/other",1001),true);
});
test("client aborts, quota and account limits never poison planner health",()=>{
 const h=new PlannerHealth();
 for(const reason of ["aborted","quota","ineligible","rate_limit","unexpected_cost","unknown_cost"]){
  h.observe("fixture/model",{decision:null,reason,latencyMs:200},1000);
  assert.equal(h.available("fixture/model",1001),true);
  assert.equal(h.score("fixture/model",1001),0);
 }
});
test("in-flight success does not clear cooldown and healthy planners retain observations",()=>{
 const h=new PlannerHealth();
 h.observe("fixture/model",{decision:null,reason:"invalid_response",latencyMs:500},1000);
 h.observe("fixture/model",{decision:{},latencyMs:100},1001);
 assert.equal(h.available("fixture/model",1002),false);
 assert.equal(h.available("fixture/model",61000),true);
 h.observe("fixture/fast",{decision:{},latencyMs:150},1000);
 h.observe("fixture/slow",{decision:{},latencyMs:4500},1000);
 assert.ok(h.score("fixture/fast",1001)>h.score("fixture/slow",1001));
});
