import test from "node:test";
import assert from "node:assert/strict";
import {parseChatHistory} from "../lib/chat/request-history.ts";
import {createChatTimings} from "../lib/chat/timings.ts";
import {sanitizeStageMs} from "../lib/core/response-metrics.ts";

test("chat history keeps last 32 messages without accepting privileged roles",()=>{
 const input=Array.from({length:50},(_,i)=>({role:i%2===0?"user":"assistant",content:"message "+i,extra:"ignored"}));
 const result=parseChatHistory(input);
 assert.equal(result.ok,true);
 assert.equal(result.messages.length,32);
 assert.deepEqual(result.messages[0],{role:"user",content:"message 18"});
 assert.equal(result.lastUserIndex,30);
 assert.equal(result.latestUserQuery,"message 48");
 for(const value of [null,[],Array(51).fill({role:"user",content:"x"}),[{role:"system",content:"x"}],[{role:"tool",content:"x"}],[{role:"user",content:[]}],[{role:"assistant",content:"x"}]]){
  assert.equal(parseChatHistory(value).ok,false);
 }
 const long=parseChatHistory([{role:"user",content:"a".repeat(25000)}]);
 assert.equal(long.latestUserQuery.length,24000);
});

test("request timing is isolated, accumulates and measures failed operations",async()=>{
 let now=0;
 const a=createChatTimings(()=>now),b=createChatTimings(()=>now);
 assert.equal(await a.timed("auth",async()=>{now+=17;return 42;}),42);
 await assert.rejects(a.timed("attachments",async()=>{now+=9;throw Error("fixture");}),/fixture/);
 a.addStage("auth",3);a.addStage("requestBody",12);a.addStage("ownerAccess",4);
 a.addStage("auth",NaN);
 assert.deepEqual(a.stageMs,{auth:20,attachments:9,requestBody:12,ownerAccess:4});
 assert.deepEqual(b.stageMs,{});
 assert.deepEqual(sanitizeStageMs({...a.stageMs,unexpected:100}),{auth:20,requestBody:12,ownerAccess:4,attachments:9});
});
