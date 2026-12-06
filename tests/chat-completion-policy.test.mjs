import test from "node:test";
import assert from "node:assert/strict";
import {classifyChatCompletion} from "../lib/chat/completion-policy.ts";

const complete={finishReason:"stop",streamed:true,receivedDone:true,clientCancelled:false,requestAborted:false,costAnomaly:false,reportedCost:0,reply:"Yanıt",expectedModel:"fixture/free:free",actualModel:"fixture/free:free"};
const classify=extra=>classifyChatCompletion({...complete,...extra});
test("completed SSE and JSON replies can enter the existing private cache",()=>{
 for(const extra of [{},{streamed:false,receivedDone:undefined}]){
  const r=classify(extra);
  assert.equal(r.status,"complete");assert.equal(r.healthy,true);assert.equal(r.recordHealth,true);assert.equal(r.cacheable,true);assert.equal(r.notice,undefined);
 }
});
test("SSE stop without terminal marker is interrupted, not reusable",()=>{
 const r=classify({receivedDone:false});
 assert.equal(r.status,"interrupted");assert.equal(r.healthy,false);assert.equal(r.cacheable,false);assert.ok(r.notice);
});
test("partial output and provider filtering preserve continuation status without cache",()=>{
 for(const [finishReason,status] of [["length","length"],["content_filter","filtered"],["error","interrupted"]]){
  const r=classify({finishReason,receivedDone:false});
  assert.equal(r.status,status);assert.equal(r.cacheable,false);assert.ok(r.notice);
 }
});
test("JSON provider errors take precedence over misleading stop markers",()=>{
 const r=classify({streamed:false,providerError:true});
 assert.equal(r.status,"interrupted");assert.equal(r.cacheable,false);assert.equal(r.healthy,false);assert.ok(r.notice);
});
test("cancelled clients do not populate caches or bias health observations",()=>{
 for(const extra of [{requestAborted:true},{clientCancelled:true}]){
  const r=classify(extra);assert.equal(r.cacheable,false);assert.equal(r.recordHealth,false);
 }
});
test("unknown cost, mismatched model, unexpected charges and empty replies cannot populate cache",()=>{
 for(const extra of [{reportedCost:undefined},{reportedCost:1},{reportedCost:NaN},{actualModel:"fixture/other:free"},{costAnomaly:true},{reply:"  "}]){
  assert.equal(classify(extra).cacheable,false);
 }
});

test("empty stop is incomplete rather than a successful answer",()=>{
 const r=classify({reply:" "});
 assert.equal(r.status,"interrupted");assert.equal(r.healthy,false);assert.ok(r.notice);
});
test("length notice reports the actual dispatched cap and warns about paid continuation",()=>{
 const r=classify({finishReason:"length",outputLimit:12345,outputLimitReason:"budget",paid:true});
 assert.equal(r.status,"length");assert.match(r.notice,/12345 token/);assert.match(r.notice,/bütçe/);assert.match(r.notice,/yeni bir ücretli istek/);
});
