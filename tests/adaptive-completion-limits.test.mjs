import test from "node:test";
import assert from "node:assert/strict";
import {completionTokenLimit} from "../lib/core/chat-profiles.ts";
import {modelOutputLimit,affordableOutput} from "../lib/core/model-policy.ts";
const model={id:"fixture/claude",context:100000,maxCompletionTokens:32000,vision:false,prompt:0.000003,completion:0.000015,request:0,image:0,supported:[]};
test("code generation gets longer output even with concise style",()=>{
 assert.equal(completionTokenLimit("balanced","concise",false,"Hesap makinesi kodu yaz"),16384);
 assert.equal(completionTokenLimit("fast","concise",false,"Python kodu yaz"),16384);
 assert.equal(completionTokenLimit("balanced","normal",false,"Kaldığın yerden devam et"),16384);
 assert.equal(completionTokenLimit("fast","concise",false,"Merhaba"),512);
 assert.equal(completionTokenLimit("balanced","normal",false,"Python kodu yaz",true),4096);
});
test("output stays within provider maximum and remaining context",()=>{
 assert.equal(modelOutputLimit(model,10000,16384),16384);
 assert.equal(modelOutputLimit({...model,maxCompletionTokens:8192},10000,16384),8192);
 assert.equal(modelOutputLimit(model,98000,16384),2000);
 assert.equal(modelOutputLimit({...model,maxCompletionTokens:undefined},10000,16384),4096);
 assert.equal(modelOutputLimit(model,100001,16384),0);
});
test("larger output cannot exceed paid reservation budget",()=>{
 const desired=modelOutputLimit(model,1000,16384);
 assert.ok(affordableOutput(model,1000,desired,50000)<desired);
 assert.equal(affordableOutput(model,1000,desired,1000),0);
});
