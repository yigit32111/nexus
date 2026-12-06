import test from "node:test";
import assert from "node:assert/strict";
import {completionTokenLimit,prefersModelOutputCapacity,codeImplementationRequest,codeCompletionInstruction} from "../lib/core/chat-profiles.ts";
import {modelOutputLimit,affordableOutput,estimateReservation,answerOutputLimit,MAX_CHAT_REQUEST_MICROUSD,capChatRequestBudget} from "../lib/core/model-policy.ts";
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

test("zero-price completion handles exact zero and fixed-cost boundaries without NaN",()=>{
 const free={...model,prompt:0,completion:0,request:0,image:0};
 assert.equal(affordableOutput(free,100,1024,0),1024);
 const fixed={...free,request:0.001};
 const cost=estimateReservation(fixed,100,0,false,0);
 assert.equal(affordableOutput(fixed,100,1024,cost),1024);
 assert.equal(affordableOutput(fixed,100,1024,cost-1),0);
 for(const value of [NaN,Infinity,-1,1.5])assert.equal(affordableOutput(free,100,1024,value),0);
});
test("vision and rounding use identical reservation and affordability arithmetic",()=>{
 const vision={...model,image:0.004};
 for(const budget of [0,9000,10000,20000,50000]){
  const limit=affordableOutput(vision,1000,4096,budget,2);
  if(limit>0)assert.ok(estimateReservation(vision,1000,2,false,limit)<=budget);
  if(limit<4096)assert.ok(estimateReservation(vision,1000,2,false,limit+1)>budget);
 }
});

test("explicit long-form work uses verified model capacity, not an arbitrary 16k ceiling",()=>{
 for(const q of ["Python kodu yaz","Eksiksiz rapor hazırla","Detaylı açıkla","Kaldığın yerden devam et"]){
  assert.equal(prefersModelOutputCapacity("balanced","normal",q),true,q);
  assert.equal(prefersModelOutputCapacity("deep","normal",q,true),false,q);
 }
 assert.equal(prefersModelOutputCapacity("balanced","normal","Merhaba"),false);
 assert.equal(answerOutputLimit({...model,completion:0.000005},1000,16384,1000000,0,true).maxCompletionTokens,32000);
 assert.equal(answerOutputLimit(model,1000,8192,1000000,0,false).maxCompletionTokens,8192);
 assert.equal(answerOutputLimit({...model,maxCompletionTokens:undefined},1000,16384,1000000,0,true).maxCompletionTokens,4096);
 assert.equal(answerOutputLimit({...model,prompt:0.000001},98000,16384,1000000,0,true).maxCompletionTokens,2000);
});
test("long paid outputs remain constrained by existing verified budget, no unknown budget expansion",()=>{
 for(const budget of [0,1000,50000,100000,700000]){
  const r=answerOutputLimit(model,1000,16384,budget,0,true);
  if(r.maxCompletionTokens>0)assert.ok(estimateReservation(model,1000,0,false,r.maxCompletionTokens)<=budget);
  if(r.maxCompletionTokens<32000)assert.equal(r.limitReason,"budget");
 }
 assert.equal(answerOutputLimit(model,1000,16384,undefined,0,true).maxCompletionTokens,0);
 const free={...model,prompt:0,completion:0};
 assert.equal(answerOutputLimit(free,1000,16384,undefined,0,true).maxCompletionTokens,32000);
});

test("the universal chat cap is 400000 microUSD and never increases existing limits",()=>{
 assert.equal(MAX_CHAT_REQUEST_MICROUSD,400000);
 for(const amount of [0,20000,300000,400000,10000000]){
  assert.equal(capChatRequestBudget(amount),Math.min(amount,400000));
 }
 for(const bad of [undefined,null,NaN,Infinity,-1,1.5,"400000"])assert.equal(capChatRequestBudget(bad),0);
});
test("all paid model reservations include input, completion, cache ceiling and margin under the 40 cent cap",()=>{
 for(const m of [
  model,
  {...model,id:"fixture/expensive",prompt:0.000015,completion:0.000075,cachedInputCeiling:0.00003},
  {...model,id:"fixture/economical",prompt:0.0000002,completion:0.0000012},
  {...model,id:"fixture/fixed",request:0.01,image:0.004}
 ]){
  for(const budget of [10000,300000,400000,2000000]){
   for(const prefer of [false,true]){
    const r=answerOutputLimit(m,1000,16384,budget,2,prefer);
    if(r.maxCompletionTokens>0)assert.ok(estimateReservation(m,1000,2,false,r.maxCompletionTokens)<=Math.min(budget,400000));
   }
  }
 }
 const costly={...model,prompt:0.001};
 assert.equal(answerOutputLimit(costly,1000,16384,2000000,0,true).maxCompletionTokens,0);
 const free={...model,prompt:0,completion:0};
 assert.equal(estimateReservation(free,1000,0,false,answerOutputLimit(free,1000,16384,undefined,0,true).maxCompletionTokens),0);
});

test("an explicitly approved existing account budget may replace only the fixed request cap",()=>{
 const opted=answerOutputLimit(model,1000,16384,1000000,0,true,true);
 assert.equal(opted.maxCompletionTokens,32000);
 assert.ok(estimateReservation(model,1000,0,false,opted.maxCompletionTokens)<=1000000);
 assert.equal(capChatRequestBudget(120000,true),120000);
 assert.equal(capChatRequestBudget(1000000,true),1000000);
 for(const bad of [undefined,null,NaN,Infinity,-1,1.5])assert.equal(capChatRequestBudget(bad,true),0);
 assert.equal(answerOutputLimit(model,1000,16384,undefined,0,true,true).maxCompletionTokens,0);
});

test("short game and application creation prompts enter existing code completion policy",()=>{
 for(const q of ["Bir oyun yap","3D oyun oluştur","Bir uygulama geliştir","Make a game","Build a website"]){
  assert.equal(codeImplementationRequest(q),true,q);
  assert.equal(completionTokenLimit("balanced","balanced",false,q),16384);
  assert.equal(prefersModelOutputCapacity("balanced","balanced",q),true);
  assert.match(codeCompletionInstruction(q),/tamamlanmış kodu/);
  assert.equal(codeCompletionInstruction(q,true),"");
 }
 for(const q of ["Oyun nedir?","Bu oyun kaç lira?","Hangi oyun daha iyi?","Merhaba"]){
  assert.equal(codeImplementationRequest(q),false,q);
  assert.equal(codeCompletionInstruction(q),"");
 }
});

test("subscription profile caps do not limit catalog-backed paid output; existing financial protections still apply",async()=>{
 const {subscriptionChatBudget,paidChatUsesModelCapacity}=await import("../lib/core/chat-spending.ts");
 const longModel={...model,context:200_000,maxCompletionTokens:100_000,completion:0.00001,prompt:0.000001};
 const prefer=paidChatUsesModelCapacity(true,false,true,true);
 for(const monthly of [0,92_000,400_000,2_000_000,5_000_000]){
  for(const approved of [false,true]){
   const capped=capChatRequestBudget(5_000_000,approved);
   const budget=subscriptionChatBudget(capped,{pro:true,monthly,extra:5_000_000});
   const results=[512,1024,8192,16384].map(profile=>answerOutputLimit(longModel,1000,profile,budget,0,prefer,approved));
   assert.ok(results.every(r=>r.maxCompletionTokens===results[0].maxCompletionTokens));
   const r=results[0];
   assert.ok(r.maxCompletionTokens<=longModel.maxCompletionTokens);
   if(r.maxCompletionTokens>0)assert.ok(estimateReservation(longModel,1000,0,false,r.maxCompletionTokens)<=Math.min(monthly,capped));
   if(monthly===0)assert.equal(r.maxCompletionTokens,0);
   if(monthly>=2_000_000&&approved)assert.equal(r.maxCompletionTokens,100_000);
  }
 }
});
