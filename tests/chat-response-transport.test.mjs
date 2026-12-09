import test from "node:test";
import assert from "node:assert/strict";
import {newChatResponseState,consumeChatResponse,applyChatFrame} from "../lib/chat/response-transport.ts";
const observers=()=>({onUpdate:()=>{},onNotice:()=>{},onUsage:()=>{}});
const stream=(frames)=>new Response(frames.map(x=>"data: "+(typeof x==="string"?x:JSON.stringify(x))+"\n\n").join(""),{headers:{"Content-Type":"text/event-stream"}});
test("SSE transport captures output and structured completion",async()=>{
 const state=newChatResponseState(),notices=[],usage=[];
 await consumeChatResponse(stream([{type:"response_model",model:"fixture/model"},{type:"content",text:"İlk "},{type:"content",text:"parça"},{type:"completion_status",status:"length"},{type:"completion_notice",text:"Limit"},{type:"usage",usage:{model:"fixture/model",promptTokens:3,completionTokens:5,estimated:false}},"[DONE]"]),state,{onUpdate:()=>{},onNotice:x=>notices.push(x),onUsage:(m,x)=>usage.push([m,x.completionTokens])});
 assert.equal(state.content,"İlk parça");assert.equal(state.completionStatus,"length");assert.equal(state.model,"fixture/model");assert.deepEqual(notices,["Limit"]);assert.deepEqual(usage,[["fixture/model",5]]);
});
test("missing terminal marker is not treated as complete",async()=>{
 const s=newChatResponseState();
 await consumeChatResponse(stream([{type:"content",text:"partial"},{type:"completion_status",status:"complete"}]),s,observers());
 assert.equal(s.content,"partial");assert.equal(s.completionStatus,"interrupted");
});
test("malformed and post-DONE frames do not overwrite state",()=>{
 const s=newChatResponseState(),o=observers();
 for(const f of ["{bad",JSON.stringify({type:"content",text:"first"}),JSON.stringify({type:"response_model",model:"fixture/model"}),JSON.stringify({type:"response_model",model:123}),"[DONE]",JSON.stringify({type:"content",text:"bad"})])applyChatFrame(f,s,o);
 assert.equal(s.content,"first");assert.equal(s.model,"fixture/model");
});
test("JSON transport validates text, completion and source data",async()=>{
 const s=newChatResponseState();
 await consumeChatResponse(Response.json({reply:"text",reasoning:[],model:"fixture/model",completionStatus:"length",ragSources:[{fileName:"a",snippet:"b"},null,{}]}),s,observers());
 assert.equal(s.content,"text");assert.equal(s.reasoning,"");assert.equal(s.completionStatus,"length");assert.deepEqual(s.ragSources,[{fileName:"a",snippet:"b"}]);
});
test("transport errors preserve already received text",async()=>{
 const s=newChatResponseState();let sent=false;
 const body=new ReadableStream({pull(c){if(!sent){sent=true;c.enqueue(new TextEncoder().encode('data: {"type":"content","text":"partial"}\n\n'));}else c.error(Error("network"));}},{highWaterMark:0});
 await assert.rejects(consumeChatResponse(new Response(body,{headers:{"Content-Type":"text/event-stream"}}),s,observers()),/network/);
 assert.equal(s.content,"partial");assert.equal(s.done,false);
});

test("a malformed or conflicting content stream is never marked complete",async()=>{
 for(const bad of ["bad-json",null,{type:"content",text:42},{type:"completion_status",status:"unexpected"},{type:"completion_status",status:"length"}]){
  const state=newChatResponseState();
  await consumeChatResponse(stream([{type:"content",text:"partial"},{type:"completion_status",status:"complete"},bad,"[DONE]"]),state,observers());
  assert.equal(state.content,"partial");
  assert.equal(state.completionStatus,"interrupted");
 }
});
test("empty terminal responses are not complete, while explicit filtering is preserved",async()=>{
 for(const response of [stream(["[DONE]"]),Response.json({reply:"",completionStatus:"complete"})]){
  const s=newChatResponseState();await consumeChatResponse(response,s,observers());
  assert.equal(s.completionStatus,"interrupted");
 }
 const s=newChatResponseState();await consumeChatResponse(stream([{type:"completion_status",status:"filtered"},"[DONE]"]),s,observers());
 assert.equal(s.completionStatus,"filtered");
});
test("terminal marker closes the reader without requiring EOF or cancellation acknowledgement",async()=>{
 let cancelled=false;
 const body=new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('data: {"type":"content","text":"finished"}\n\ndata: [DONE]\n\n'));},cancel(){cancelled=true;return new Promise(()=>{});}});
 const s=newChatResponseState();
 await consumeChatResponse(new Response(body,{headers:{"Content-Type":"text/event-stream"}}),s,observers());
 assert.equal(s.completionStatus,"complete");assert.equal(s.content,"finished");assert.equal(cancelled,true);assert.equal(body.locked,false);
});
