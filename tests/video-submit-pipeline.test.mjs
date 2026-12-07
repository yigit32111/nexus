import test from "node:test";
import assert from "node:assert/strict";
import {submitVideoPipeline} from "../lib/providers/video-submit-pipeline.ts";
import {VIDEO_SAFETY_POLICY} from "../lib/providers/video-safety.ts";
const owner="10000000-0000-4000-8000-000000000001",requestId="20000000-0000-4000-8000-000000000002";
const models=[{id:"fixture/video",name:"Fixture",durations:[4],ratios:["16:9"],resolutions:["720p"],audio:false,pricingSkus:{}}];
const input={model:"fixture/video",prompt:"A paper boat",duration:4,aspect_ratio:"16:9",resolution:"720p",generate_audio:false};
function fixture(){
 let now=10000;const calls=[],claimed=new Set();
 const quote={request:input,upperBoundMicrousd:500,issuedAt:9000,expiresAt:11000};
 const limits={wallet:1000,daily:1000,global:1000,perRequest:1000};
 const options={enabled:true,owner,requestId,input,models,maxAuthorizedMicrousd:500,signal:new AbortController().signal,now:()=>now,
 moderator:{prompt:async()=>{calls.push("moderate");return {policy:VIDEO_SAFETY_POLICY,coverage:"prompt",complete:true,decision:"allow"};},media:async()=>null},
 ops:{quote:async()=>{calls.push("quote");return {quote,limits};},reserve:async(o,id,hash,model,amount)=>{calls.push("reserve");assert.equal(o,owner);assert.equal(amount,500);assert.match(hash,/^[0-9a-f]{64}$/);if(claimed.has(id))return false;claimed.add(id);return true;},record:async()=>{calls.push("record");return true;},unknown:async()=>calls.push("unknown")},
 transport:{submit:async()=>{calls.push("submit");return {status:202,body:{id:"fixture-job",status:"pending"}};},poll:async()=>{throw Error("unexpected");},content:async()=>{throw Error("unexpected");}}};
 return {options,calls,advance:()=>{now=12000;}};
}
test("moderation, quote, atomic hold, dispatch and record occur in order",async()=>{
 const {options,calls}=fixture();
 assert.deepEqual(await submitVideoPipeline(options),{status:"accepted",requestId,state:"active"});
 assert.deepEqual(calls,["moderate","quote","reserve","submit","record"]);
});
test("disabled, missing moderation or blocked prompt never reserve or dispatch",async()=>{
 const {options,calls}=fixture();
 assert.equal((await submitVideoPipeline({...options,enabled:false})).status,"disabled");
 assert.equal((await submitVideoPipeline({...options,moderator:null})).status,"disabled");
 assert.equal((await submitVideoPipeline({...options,moderator:{...options.moderator,prompt:async()=>({policy:VIDEO_SAFETY_POLICY,coverage:"prompt",complete:true,decision:"block"})}})).status,"blocked");
 assert.deepEqual(calls,[]);
});
test("unverified price and insufficient user authorization cannot reserve",async()=>{
 const {options,calls}=fixture();
 assert.equal((await submitVideoPipeline({...options,maxAuthorizedMicrousd:499})).status,"not_authorized");
 assert.deepEqual(calls,["moderate","quote"]);
});
test("concurrent duplicate requests can only dispatch once",async()=>{
 const {options,calls}=fixture();
 const results=await Promise.all(Array.from({length:8},()=>submitVideoPipeline(options)));
 assert.equal(results.filter(r=>r.status==="accepted").length,1);
 assert.equal(calls.filter(c=>c==="submit").length,1);
});
test("ambiguous dispatch retains claim and does not retry",async()=>{
 const {options,calls}=fixture();
 options.transport.submit=async()=>{calls.push("submit");throw Error("unknown");};
 assert.equal((await submitVideoPipeline(options)).status,"unresolved");
 assert.equal((await submitVideoPipeline(options)).status,"not_authorized");
 assert.equal(calls.filter(c=>c==="submit").length,1);assert.ok(calls.includes("unknown"));
});
test("quote expiry after reservation prevents dispatch and retains hold",async()=>{
 const {options,calls,advance}=fixture();const reserve=options.ops.reserve;
 options.ops.reserve=async(...args)=>{const result=await reserve(...args);advance();return result;};
 assert.equal((await submitVideoPipeline(options)).status,"unresolved");
 assert.deepEqual(calls,["moderate","quote","reserve","unknown"]);
});

test("non-cooperative price lookup deadline never reserves or dispatches",async()=>{
 const {options,calls}=fixture();options.deadlines={quoteMs:5};
 options.ops.quote=()=>new Promise(()=>{});
 assert.equal((await submitVideoPipeline(options)).status,"unavailable");
 assert.deepEqual(calls,["moderate"]);
});
test("lost reservation reply never dispatches even if a late commit succeeds",async()=>{
 const {options,calls}=fixture();options.deadlines={ledgerMs:5};
 let release;options.ops.reserve=()=>new Promise(resolve=>{release=resolve;});
 assert.equal((await submitVideoPipeline(options)).status,"unresolved");
 release(true);await Promise.resolve();
 assert.equal(calls.includes("submit"),false);assert.equal(calls.includes("unknown"),false);
});
test("non-cooperative dispatch deadline retains claim and never retries POST",async()=>{
 const {options,calls}=fixture();options.deadlines={dispatchMs:5};
 let release;options.transport.submit=()=>new Promise(resolve=>{calls.push("submit");release=resolve;});
 assert.equal((await submitVideoPipeline(options)).status,"unresolved");
 release({status:202,body:{id:"late-fixture",status:"pending"}});await Promise.resolve();
 assert.equal((await submitVideoPipeline(options)).status,"not_authorized");
 assert.equal(calls.filter(x=>x==="submit").length,1);assert.equal(calls.includes("record"),false);assert.ok(calls.includes("unknown"));
});
test("lost record reply and hanging unknown marker both return unresolved",async()=>{
 const {options,calls}=fixture();options.deadlines={ledgerMs:5};
 options.ops.record=()=>new Promise(()=>{});options.ops.unknown=()=>new Promise(()=>{});
 assert.equal((await submitVideoPipeline(options)).status,"unresolved");
 assert.equal(calls.filter(x=>x==="submit").length,1);
});
test("aborted caller cannot receive accepted result after record has started",async()=>{
 const {options}=fixture();const c=new AbortController();options.signal=c.signal;
 options.ops.record=async()=>{c.abort();return true;};
 assert.equal((await submitVideoPipeline(options)).status,"unresolved");
});
