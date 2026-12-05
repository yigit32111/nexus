import test from "node:test";
import assert from "node:assert/strict";
import {measureAutoChatResponse} from "../lib/core/auto-chat-benchmark.ts";
import {benchmarkCase} from "../lib/core/model-benchmark.ts";
const c=benchmarkCase("math-1"),model="fixture/model";
const usage={model,promptTokens:20,completionTokens:2,estimated:false,costMicrousd:11};
const payload={model,reply:"391",completionStatus:"complete",usage};
test("HTTP failure cannot score even with an otherwise correct answer and usage",async()=>{
 const good=await measureAutoChatResponse(Response.json(payload),c);
 assert.equal(good.passed,true);
 const bad=await measureAutoChatResponse(Response.json(payload,{status:503}),c);
 assert.equal(bad.measured,false);assert.equal(bad.passed,false);assert.equal(bad.metrics.costMicrousd,11);
});
test("broken stream preserves reported usage but is not a measured pass",async()=>{
 let n=0;
 const body=new ReadableStream({pull(controller){
  if(n++===0)controller.enqueue(new TextEncoder().encode([ {type:"content",text:"391"},{type:"completion_status",status:"complete"},{type:"usage",usage} ].map(x=>"data: "+JSON.stringify(x)+"\n\n").join("")));
  else controller.error(Error("fixture disconnect"));
 }},{highWaterMark:0});
 const result=await measureAutoChatResponse(new Response(body,{headers:{"content-type":"text/event-stream"}}),c);
 assert.equal(result.measured,false);assert.equal(result.passed,false);assert.equal(result.metrics.costMicrousd,11);
});
test("malformed response is unmeasured instead of crashing the report",async()=>{
 const result=await measureAutoChatResponse(new Response("invalid"),c);
 assert.equal(result.measured,false);assert.equal(result.passed,false);
});
