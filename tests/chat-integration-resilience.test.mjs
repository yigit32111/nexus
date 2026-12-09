import test from "node:test";
import assert from "node:assert/strict";
import {readSseData} from "../lib/core/sse-data.ts";
import {fetchUntilHeaders,retryCompletion} from "../lib/core/provider-timeout.ts";
import {requestModelDecision,applyModelDecision} from "../lib/core/model-intelligence.ts";
import {automaticIntelligence} from "../lib/core/automatic-intelligence.ts";
import {PrivateResponseCache,cachedChatResponse} from "../lib/core/private-response-cache.ts";
import {settleKnownCost,paidRejectionCost} from "../lib/core/credit-settlement.ts";
import {sanitizeMetrics} from "../lib/core/response-metrics.ts";
function chunks(text,step=1){
 const bytes=new TextEncoder().encode(text);
 return new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=step)c.enqueue(bytes.slice(i,i+step));c.close();}});
}
async function collect(body,limit){const events=[];for await(const e of readSseData(body,limit))events.push(e);return events;}
test("SSE handles byte-split Turkish UTF-8, CRLF, comments and an unterminated final frame",async()=>{
 const message=JSON.stringify({type:"content",text:"İstanbul çığ 😀"});
 const usage=JSON.stringify({type:"usage",usage:{promptTokens:12,completionTokens:4}});
 const body=chunks(": heartbeat\r\n\r\ndata: "+message+"\r\n\r\ndata: "+usage);
 assert.deepEqual(await collect(body),[message,usage]);assert.equal(body.locked,false);
});
test("SSE rejects oversized unfinished frames and releases reader",async()=>{
 let cancelled=false;
 const body=new ReadableStream({start(c){c.enqueue(new TextEncoder().encode("data: "+"x".repeat(100)));},cancel(){cancelled=true;}});
 await assert.rejects(collect(body,32),/SSE_FRAME_LIMIT/);
 assert.equal(cancelled,true);assert.equal(body.locked,false);
});
test("SSE read errors retain only complete earlier frames",async()=>{
 let sent=false;
 const body=new ReadableStream({pull(c){if(!sent){sent=true;c.enqueue(new TextEncoder().encode("data: first\n\ndata: unfinished"));}else c.error(Error("network"));}},{highWaterMark:0});
 const seen=[];
 await assert.rejects(async()=>{for await(const e of readSseData(body))seen.push(e);},/network/);
 assert.deepEqual(seen,["first"]);assert.equal(body.locked,false);
});
test("cached response traverses the same wire parser without provider calls",async()=>{
 const cache=new PrivateResponseCache();
 const key=cache.key("account-a","question");cache.put(key,"Örnek yanıt",100);
 assert.equal(cache.get(cache.key("account-b","question"),101),undefined);
 const res=cachedChatResponse(cache.get(key,101),"fixture/free",true,1);
 const data=await collect(res.body);
 assert.equal(data.at(-1),"[DONE]");
 assert.equal(JSON.parse(data[0]).text,"Örnek yanıt");
 const usage=sanitizeMetrics(JSON.parse(data[1]).usage);
 assert.equal(usage.cacheHit,true);assert.equal(usage.costMicrousd,0);
});
test("503 permits one bounded retry while 429 and aborted requests do not retry",async()=>{
 let calls=0;
 const signal=new AbortController().signal;
 const next=async()=>{calls++;return new Response("ok");};
 const res=await retryCompletion(new Response("busy",{status:503}),signal,next);
 assert.equal(await res.text(),"ok");assert.equal(calls,1);
 const limited=new Response("limit",{status:429});
 assert.equal(await retryCompletion(limited,signal,next),limited);
 const abort=new AbortController();abort.abort();
 const failed=new Response("busy",{status:503});
 assert.equal(await retryCompletion(failed,abort.signal,next),failed);
 assert.equal(calls,1);
});
test("provider header deadline is distinct from caller abort",async()=>{
 const wait=signal=>new Promise((_,reject)=>{
  if(signal.aborted)reject(signal.reason);
  else signal.addEventListener("abort",()=>reject(signal.reason),{once:true});
 });
 const timed=await fetchUntilHeaders(wait,new AbortController().signal,5);
 assert.equal(timed.status,504);
 const controller=new AbortController();controller.abort();
 await assert.rejects(fetchUntilHeaders(wait,controller.signal,5),{name:"AbortError"});
});
test("mock planner failure does not enable forbidden web or charge a paid model",async()=>{
 const query="Web araması yapma, fotosentez nedir?";
 const prefs={webAccess:false};
 const fallback=automaticIntelligence(query,prefs,{attachments:false,comparison:false,live:false});
 const route={model:{id:"fixture/free",supported:["response_format"]},maxPrice:{prompt:0,completion:0,request:0,image:0}};
 let calls=0;
 const result=await requestModelDecision({query,key:"fixture",route,signal:new AbortController().signal,fetcher:async()=>{calls++;return new Response("bad response",{status:500});}});
 assert.equal(result.reason,"provider_error");assert.equal(result.decision,null);assert.equal(calls,1);
 assert.equal((result.decision?applyModelDecision(fallback,result.decision,prefs,false):fallback).webAllowed,false);
 assert.equal(await settleKnownCost(paidRejectionCost(result.status),async()=>{throw Error("must not settle unknown cost");}),"unknown_cost");
});
