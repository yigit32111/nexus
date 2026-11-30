import test from "node:test";
import assert from "node:assert/strict";
import {ModelHealth} from "../lib/core/model-health.ts";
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
