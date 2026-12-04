import test from "node:test";import assert from "node:assert/strict";import {chooseModel,estimateReservation,parsePrice} from "../lib/core/model-policy.ts";
const mk=(id,extra={})=>({id,context:64000,vision:false,prompt:0,completion:0,request:0,image:0,supported:[],...extra});
test("auto excludes paid and vision-incompatible models",()=>assert.equal(chooseModel([mk("paid",{vision:true,prompt:.001}),mk("text"),mk("vision",{vision:true})],"auto","","",1,100).id,"vision"));
test("invalid manual selection rejected",()=>assert.equal(chooseModel([mk("text")],"bad","","",0,100),undefined));
test("context limit enforced",()=>assert.equal(chooseModel([mk("text",{context:4000})],"auto","","",0,100),undefined));
test("free reservation and paid/web estimate",()=>{assert.equal(estimateReservation(mk("free"),100,0,false),0);assert.ok(estimateReservation(mk("free"),100,0,true)>=50000);});
test("bad pricing rejected",()=>{for(const v of [null,"",undefined,-1,"NaN",Infinity])assert.equal(parsePrice(v),null);});

test("5.4 planner context matches its small output cap without admitting paid models",()=>{
 const free=mk("small",{context:4096}),paid=mk("paid",{context:8192,prompt:0.001});
 assert.equal(chooseModel([free,paid],"auto","","",0,2500,()=>0,"planner").id,"small");
 assert.equal(chooseModel([free,paid],"auto","","",0,2500,()=>0,"answer"),undefined);
 assert.equal(chooseModel([free],"auto","","",0,3600,()=>0,"planner"),undefined);
});


test("Auto excludes models with a nonzero or invalid cached input price",()=>{
 const free=mk("fixture/regular:free");
 for(const cachedInputCeiling of [.001,NaN,Infinity,-1]){
  const candidate=mk("fixture/fast:free",{cachedInputCeiling});
  assert.equal(chooseModel([candidate,free],"auto","","Merhaba",0,100).id,free.id);
  assert.equal(chooseModel([candidate],"auto","","Merhaba",0,100),undefined);
 }
 assert.equal(chooseModel([mk("fixture/fast:free",{cachedInputCeiling:0})],"auto","","Merhaba",0,100).id,"fixture/fast:free");
});
test("routing rejects invalid context and request dimensions",()=>{
 const free=mk("fixture/free:free");
 for(const value of [-1,NaN,Infinity,1.5]){
  assert.equal(chooseModel([free],"auto","","",value,100),undefined);
  assert.equal(chooseModel([free],"auto","","",0,value),undefined);
 }
 for(const context of [Infinity,NaN,64000.5])assert.equal(chooseModel([mk("fixture/free:free",{context})],"auto","","",0,100),undefined);
});
test("Auto takes one health sample per eligible free candidate and ignores invalid telemetry",()=>{
 const models=[mk("fixture/z:free",{created:Infinity}),mk("fixture/a:free"),mk("fixture/paid",{prompt:.01})];
 const seen=[];
 const selected=chooseModel(models,"auto","","",0,100,id=>{seen.push(id);return id.includes("/z")?NaN:1000});
 assert.equal(selected.id,"fixture/a:free");
 assert.deepEqual(seen,["fixture/z:free","fixture/a:free"]);
 assert.equal(chooseModel([...models].reverse(),"auto","","",0,100,()=>NaN).id,selected.id);
});
test("Auto penalizes unhealthy models without letting positive telemetry dominate task suitability",()=>{
 const fast=mk("fixture/fast:free"),other=mk("fixture/other:free");
 assert.equal(chooseModel([fast,other],"auto","","Merhaba",0,100,id=>id===fast.id?-5:0).id,other.id);
 assert.equal(chooseModel([fast,other],"auto","","Merhaba",0,100,id=>id===other.id?1e9:0).id,fast.id);
});
