import test from "node:test";
import assert from "node:assert/strict";
import {ModelHealth} from "../lib/core/model-health.ts";
import {combinedHealthPenalty,persistedHealthPenalty} from "../lib/core/health-weight.ts";
import {chooseModel} from "../lib/core/model-policy.ts";
const mk=id=>({id,context:64000,vision:false,prompt:0,completion:0,request:0,image:0,supported:[]});
test("health scoring uses observed reliability and latency without additional calls",()=>{
 const h=new ModelHealth();
 h.observe("fast",true,500,1000);h.observe("slow",true,30000,1000);
 assert.ok(h.score("fast",1001)>h.score("slow",1001));
 assert.equal(chooseModel([mk("slow"),mk("fast")],"auto","","hello",0,100,id=>h.score(id,1001)).id,"fast");
 assert.equal(h.score("fast",3601000),0);
});
test("repeated transient failures temporarily block a model then expire",()=>{
 const h=new ModelHealth();
 for(let i=0;i<3;i++)h.observe("bad",false,1000,1000+i);
 assert.equal(h.available("bad",1003),false);
 assert.equal(h.available("bad",61002),true);
 assert.equal(h.available("unknown",1003),true);
});
test("health scoring never makes paid or vision-incompatible models eligible",()=>{
 const paid={...mk("paid"),prompt:0.01,vision:true};
 const vision={...mk("vision"),vision:true};
 assert.equal(chooseModel([paid,mk("fast"),vision],"auto","","image",1,100,id=>id==="paid"?100:0).id,"vision");
});


test("overlapping model observations are not counted twice",()=>{
 assert.equal(combinedHealthPenalty(-2,-2),-2);
 assert.equal(combinedHealthPenalty(-1,-3),-3);
 assert.equal(combinedHealthPenalty(0,-2),-2);
 assert.equal(combinedHealthPenalty(-2,NaN),-2);
 assert.equal(combinedHealthPenalty(100,Infinity),0);
 assert.equal(combinedHealthPenalty(-100,0),-5);
});
test("stored health observations require valid measurements and timestamp",()=>{
 const now=Date.parse("2026-12-04T10:00:00Z");
 const row={samples:10,latency_ms:15000,failure_rate:0.5,updated_at:new Date(now).toISOString()};
 assert.ok(persistedHealthPenalty(row,now)<0);
 for(const change of [{samples:2},{samples:NaN},{samples:3.5},{latency_ms:-1},{latency_ms:120001},{failure_rate:-0.1},{failure_rate:1.1},{updated_at:"invalid"},{updated_at:new Date(now+1).toISOString()},{updated_at:new Date(now-86400000).toISOString()}]){
  assert.equal(persistedHealthPenalty({...row,...change},now),0,JSON.stringify(change));
 }
 assert.equal(persistedHealthPenalty(null,now),0);
});
test("stored health penalizes recent reliable evidence proportionately",()=>{
 const now=Date.parse("2026-12-04T10:00:00Z");
 const row={samples:20,latency_ms:15000,failure_rate:0.5,updated_at:new Date(now).toISOString()};
 const recent=persistedHealthPenalty(row,now);
 assert.ok(persistedHealthPenalty({...row,samples:3},now)>recent);
 assert.ok(persistedHealthPenalty({...row,updated_at:new Date(now-43200000).toISOString()},now)>recent);
 assert.ok(persistedHealthPenalty({...row,failure_rate:0,latency_ms:100},now)>recent);
});

test("malformed and out-of-order observations cannot reset newer failure state",()=>{
 const h=new ModelHealth();
 for(let i=0;i<3;i++)h.observe("bad",false,1000,1000+i);
 const score=h.score("bad",1003);
 for(const time of [999,NaN,Infinity,-1,1.5])h.observe("bad",true,1,time);
 h.observe("bad","true",1,1003);
 assert.equal(h.available("bad",1003),false);
 assert.equal(h.score("bad",1003),score);
 h.observe("bad",true,1,61003);
 assert.equal(h.available("bad",61003),true);
});
test("recent latency can outweigh default preference without overriding manual selection",()=>{
 const h=new ModelHealth();
 const models=[mk("first"),mk("second")];
 for(let n=0;n<10;n++){
  h.observe("first",true,8000,1000+n);
  h.observe("second",true,1200,1000+n);
 }
 const pick=(choice,now)=>chooseModel(models,choice,"first","hello",0,100,id=>h.score(id,now)).id;
 assert.equal(pick("auto",1010),"second");
 assert.equal(pick("first",1010),"first");
 assert.equal(pick("auto",3601010),"first");
});
