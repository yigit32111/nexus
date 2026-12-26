import test from "node:test";
import assert from "node:assert/strict";
import {turnOutput,turnDeadline,withJobDeadline,remainingTime,workReplyFits} from "../lib/chat/job-limits.ts";

test("exact storage limits preserve completion and text",()=>{
 const c="a".repeat(80000),r="b".repeat(40000);
 assert.deepEqual(turnOutput(c,r,true),{content:c,reasoning:r});
 assert.equal(workReplyFits("a".repeat(12000)),true);
 assert.equal(workReplyFits("a".repeat(12001)),false);
});
test("oversized final answers never split emoji or silently complete",()=>{
 const c="a".repeat(79999)+"😀";
 const partial=turnOutput(c,"",false),final=turnOutput(c,"",true);
 assert.equal(partial.completionStatus,undefined);
 assert.equal(final.content,"a".repeat(79999));
 assert.equal(final.completionStatus,"length");
 assert.ok(final.turnNotice);
 const r=turnOutput("ok","a".repeat(40001),true);
 assert.ok(r.turnNotice);
 assert.equal(r.completionStatus,undefined);
});
test("job time includes setup and leaves checkpoint reserve",()=>{
 assert.equal(turnDeadline(new Date(600000).toISOString(),0),580000);
 const expires=new Date(240000).toISOString();
 assert.equal(turnDeadline(expires,30000),220000);
 const req=new Request("https://example.test",{headers:{"x-deadline":"1"}});
 assert.equal(remainingTime(req,50000),Infinity);
 withJobDeadline(req,turnDeadline(expires,30000));
 assert.equal(remainingTime(req,50000),170000);
 assert.equal(remainingTime(req,230000),0);
});
