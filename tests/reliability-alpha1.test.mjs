import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {providerCompletionStatus,transportCompletionStatus,canContinue,boundedHistoryText,CONTINUATION_PROMPT,sanitizeCompletionStatus} from "../lib/chat/completion-state.ts";
import {parseChatHistory} from "../lib/chat/request-history.ts";
import {isLocalAnswerRefinement} from "../lib/core/answer-refinement.ts";
test("completion status distinguishes length, transport failure, filtering, and normal finish",()=>{
 assert.equal(providerCompletionStatus("length"),"length");
 assert.equal(providerCompletionStatus("stop"),"complete");
 assert.equal(providerCompletionStatus("content_filter"),"filtered");
 assert.equal(providerCompletionStatus("error"),"interrupted");
 assert.equal(providerCompletionStatus(undefined),"interrupted");
 assert.equal(transportCompletionStatus(undefined,true),"complete");
 assert.equal(transportCompletionStatus("complete",false),"interrupted");
 assert.equal(transportCompletionStatus("length",true),"length");
 assert.equal(transportCompletionStatus("filtered",false),"filtered");
 assert.equal(sanitizeCompletionStatus("unknown"),undefined);
});
test("continuation is restricted to partial text with a known concrete model",()=>{
 for(const status of ["length","interrupted","stopped"])assert.equal(canContinue(status,"anthropic/example","partial"),true);
 for(const status of ["filtered","complete",undefined])assert.equal(canContinue(status,"anthropic/example","partial"),false);
 for(const model of ["auto",undefined,"https://invalid",""])assert.equal(canContinue("length",model,"partial"),false);
 assert.equal(canContinue("length","anthropic/example",""),false);
 assert.equal(isLocalAnswerRefinement([{role:"assistant",content:"partial"},{role:"user",content:CONTINUATION_PROMPT}]),true);
});
test("long assistant history preserves beginning and final code instead of clipping the tail",()=>{
 const text="BEGIN"+"x".repeat(40000)+"END";
 const bounded=boundedHistoryText("assistant",text);
 assert.equal(bounded.length,24000);
 assert.ok(bounded.startsWith("BEGIN")&&bounded.endsWith("END"));
 assert.match(bounded,/orta kısmı/);
 const parsed=parseChatHistory([{role:"user",content:"code"},{role:"assistant",content:text},{role:"user",content:CONTINUATION_PROMPT}]);
 assert.equal(parsed.ok,true);
 assert.equal(parsed.messages[1].content,bounded);
});
test("hydration no longer silently drops messages after the first 500",()=>{
 const src=readFileSync(new URL("../lib/nexus-utils.ts",import.meta.url),"utf8");
 const fn=src.slice(src.indexOf("export function safeMessageList"),src.indexOf("export function detectMemoryCandidates"));
 assert.doesNotMatch(fn,/\.slice\(0,\s*500\)/);
 assert.match(fn,/sanitizeCompletionStatus/);
});
