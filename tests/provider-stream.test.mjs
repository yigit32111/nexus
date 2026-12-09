import test from "node:test";
import assert from "node:assert/strict";
import {newProviderStreamState,consumeProviderStream} from "../lib/chat/provider-stream.ts";
const stream=(frames)=>new Response(frames.map(x=>"data: "+(typeof x==="string"?x:JSON.stringify(x))+"\n\n").join("")).body;
const observers=(extra={})=>({onContent:()=>{},onReasoning:()=>{},shouldStop:()=>false,...extra});
test("provider parser collects content, reasoning, terminal usage and finish reason",async()=>{
 const state=newProviderStreamState(),texts=[],reasoning=[];
 await consumeProviderStream(stream([{choices:[{delta:{reasoning_content:"analysis",content:"first "}}]},{choices:[{delta:{content:"second"},finish_reason:"length"}]},{usage:{cost:0.02}},"[DONE]"]),state,observers({onContent:x=>texts.push(x),onReasoning:x=>reasoning.push(x)}));
 assert.equal(state.fullReply,"first second");assert.deepEqual(texts,["first ","second"]);assert.deepEqual(reasoning,["analysis"]);assert.equal(state.finishReason,"length");assert.equal(state.providerUsage.cost,0.02);assert.equal(state.receivedDone,true);
});
test("paid stream can continue draining after client cancellation",async()=>{
 const state=newProviderStreamState();let disconnected=false;
 await consumeProviderStream(stream([{choices:[{delta:{content:"first"}}]},{choices:[{delta:{content:"second"},finish_reason:"stop"}]},{usage:{cost:0.01}},"[DONE]"]),state,observers({onContent:()=>{disconnected=true;},shouldStop:()=>disconnected&&false}));
 assert.equal(disconnected,true);assert.equal(state.fullReply,"firstsecond");assert.equal(state.providerUsage.cost,0.01);
});
test("free stream honors cancellation without reading further content",async()=>{
 const state=newProviderStreamState();let stop=false;
 await consumeProviderStream(stream([{choices:[{delta:{content:"first"}}]},{choices:[{delta:{content:"second"}}]}]),state,observers({onContent:()=>{stop=true;},shouldStop:()=>stop}));
 assert.equal(state.fullReply,"first");assert.equal(state.receivedDone,false);
});
test("network errors preserve partial response and report failure",async()=>{
 const state=newProviderStreamState();let sent=false;
 const body=new ReadableStream({pull(c){if(!sent){sent=true;c.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n'));}else c.error(Error("network"));}},{highWaterMark:0});
 await consumeProviderStream(body,state,observers());
 assert.equal(state.fullReply,"partial");assert.equal(state.finishReason,"error");assert.equal(state.receivedDone,false);
});

test("malformed frames and provider errors never become complete after a stop frame",async()=>{
 for(const bad of ["bad-json",{error:{message:"fixture"}},null,["invalid"]]){
  const state=newProviderStreamState();
  await consumeProviderStream(stream([{choices:[{delta:{content:"partial"}}]},bad,{choices:[{finish_reason:"stop"}]},{usage:{cost:0.01}},"[DONE]"]),state,observers());
  assert.equal(state.fullReply,"partial");
  assert.equal(state.finishReason,"error");
  assert.equal(state.providerUsage.cost,0.01);
  assert.equal(state.receivedDone,true);
 }
});
test("terminal marker prevents post-terminal content and usage from changing settlement inputs",async()=>{
 const state=newProviderStreamState();
 await consumeProviderStream(stream([{choices:[{delta:{content:"ok"},finish_reason:"stop"}]},{usage:{cost:0.01}},"[DONE]",{choices:[{delta:{content:"late"},finish_reason:"length"}],usage:{cost:0}}]),state,observers());
 assert.equal(state.fullReply,"ok");assert.equal(state.finishReason,"stop");assert.equal(state.providerUsage.cost,0.01);
 assert.equal(state.receivedDone,true);
});
test("incompatible terminal reasons cannot be treated as a successful completion",async()=>{
 const state=newProviderStreamState();
 await consumeProviderStream(stream([{choices:[{finish_reason:"length"}]},{choices:[{finish_reason:"stop"}]},"[DONE]"]),state,observers());
 assert.equal(state.finishReason,"error");
});
