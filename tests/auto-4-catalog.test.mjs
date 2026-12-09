import test from "node:test";
import assert from "node:assert/strict";
import {parseFreeCatalog} from "../lib/core/free-catalog.ts";
import {premiumCatalog} from "../lib/billing/premium.ts";
import {chooseModel} from "../lib/core/model-policy.ts";

const row=(id,pricing,extra={})=>({id,name:id,context_length:64000,architecture:{input_modalities:["text"],output_modalities:["text"]},pricing,...extra});
test("expanded zero-price catalog excludes paid or ambiguous entries",()=>{
 const zero={prompt:"0",completion:"0"};
 const rows=[row("example/zero",zero),row("example/model:free",zero),row("example/paid",{prompt:"0.001",completion:"0.001"}),row("openrouter/free",zero),row("example/unknown",{...zero,request:"0.01"})];
 assert.deepEqual(parseFreeCatalog({data:rows},Date.now(),true).map(m=>m.id),["example/zero","example/model:free"]);
});
test("expanded premium catalog validates prices and respects explicit allowlist",()=>{
 const pricing={prompt:"0.000001",completion:"0.000002"};
 const rows=[row("example/paid",pricing),row("example/free",{prompt:"0",completion:"0"}),row("openrouter/auto",pricing),row("example/unsafe",{...pricing,request:"0.1"})];
 assert.deepEqual(premiumCatalog(rows,undefined,true).map(m=>m.id),["example/paid"]);
 assert.equal(premiumCatalog(rows,["another/model"],true).length,0);
});
test("auto ranks simple and complex requests and cannot select paid models",()=>{
 const mk=(id,extra={})=>({id,context:64000,vision:false,prompt:0,completion:0,request:0,image:0,supported:[],...extra});
 const fast=mk("example/flash"),code=mk("example/coder",{description:"coding and programming"}),paid=mk("example/paid",{prompt:0.001,completion:0.001,description:"coding"});
 assert.equal(chooseModel([fast,code,paid],"auto","","Selam",0,100).id,fast.id);
 assert.equal(chooseModel([fast,code,paid],"auto","","Python kodu yaz",0,100).id,code.id);
 assert.equal(chooseModel([paid],"auto","","Python kodu yaz",0,100),undefined);
});
