import test from "node:test";
import assert from "node:assert/strict";
import {CHAT_ACCOUNT_HEADER,createTurnRegistry,matchesChatOwner} from "../lib/chat/turn-ownership.ts";
import {compareChatVersions} from "../lib/chat/chat-timestamps.ts";
import {decodeTurnSnapshot,followChatTurn} from "../lib/chat/resumable-turn.ts";
import {RecoveryUnavailable} from "../lib/chat/recovery.ts";
import {isVisibleMessage} from "../lib/chat/message-content.ts";
import {chatFailureText,consumeChatResponse,newChatResponseState} from "../lib/chat/response-transport.ts";
import {newProviderStreamState,consumeProviderStream} from "../lib/chat/provider-stream.ts";
import {classifyChatCompletion} from "../lib/chat/completion-policy.ts";

const id=crypto.randomUUID(),account="alice";
const job={id,chat_id:"c",status:"completed",expires_at:new Date(Date.now()+20000).toISOString()};
const message={id,role:"assistant",serverTurnId:id,pendingTurn:false,content:"ok",completionStatus:"complete"};
const chat={id:"c",updated_at:"2026-12-25T00:00:00.123456Z",user_id:account,messages:[message]};
const observers={onNotice(){},onUsage(){},onUpdate(){}};
const stream=frames=>new Response(frames.map(f=>"data: "+(typeof f==="string"?f:JSON.stringify(f))+"\n\n").join(""),{headers:{"Content-Type":"text/event-stream"}});

test("a late lease release or cancellation cannot stop another account or a replacement controller",()=>{
 const registry=createTurnRegistry();
 const a=registry.acquire(account,id),b=registry.acquire("bob",id);
 assert.equal(registry.acquire(account,id),undefined);
 registry.stop(account,id);
 assert.ok(a.controller.signal.aborted);
 assert.equal(b.controller.signal.aborted,false);
 a.release();
 const next=registry.acquire(account,id);
 a.release();
 registry.stop(account,id);
 assert.ok(next.controller.signal.aborted);
 assert.equal(b.controller.signal.aborted,false);
});
test("the session is authoritative even if the header and body agree with one another",()=>{
 const hint=new Headers({[CHAT_ACCOUNT_HEADER]:account});
 assert.equal(matchesChatOwner("bob",hint,{cloudMemoryAccountId:account}),false);
 assert.equal(matchesChatOwner(account,hint,{cloudMemoryAccountId:"bob"}),false);
 assert.equal(matchesChatOwner(account,new Headers()),true);
 assert.equal(matchesChatOwner("",new Headers()),false);
});
test("terminal history must contain a matching, finalized, visible assistant answer",()=>{
 for(const patch of [{content:"\u200b"},{content:"<think>x</think>"},{pendingTurn:true},{role:"user"},{completionStatus:"interrupted"}]){
  assert.throws(()=>decodeTurnSnapshot({job,chat:{...chat,messages:[{...message,...patch}]}},account),RecoveryUnavailable);
 }
 assert.equal(decodeTurnSnapshot({job,chat:{...chat,messages:[]}},account).job,null);
 assert.equal(decodeTurnSnapshot({job,chat},account).job.status,"completed");
 assert.equal(isVisibleMessage({...message,content:"",completionStatus:"stopped"},1,null),true);
});
test("reconnection ignores an older completion down to Postgres microseconds, without POST",async t=>{
 assert.equal(compareChatVersions(chat.updated_at,"2026-12-25T03:00:00.123456+03:00"),0);
 const calls=[],observed=[];
 t.mock.method(globalThis,"fetch",async (url,options)=>{
  calls.push([url,options]);
  return Response.json({job,chat:{...chat,updated_at:"2026-12-25T03:00:00.123455+03:00"}});
 });
 await assert.rejects(followChatTurn({account,id,initial:{job:{...job,status:"running"},chat},
   signal:new AbortController().signal,observe:s=>observed.push(s.job.status),onConnectionLost(){}}),RecoveryUnavailable);
 assert.deepEqual(observed,["running"]);
 assert.equal(calls.length,1);
 assert.equal(calls[0][1].method,undefined);
 assert.equal(calls[0][1].headers[CHAT_ACCOUNT_HEADER],account);
});
test("a malformed terminal JSON or explicit SSE error cannot be fixed by DONE",async()=>{
 for(const response of [Response.json({reply:"kept",completionStatus:null}),Response.json({reply:"kept",completionStatus:"unknown"}),
   stream([{type:"content",text:"kept"},{type:"error"},{type:"completion_status",status:"complete"},"[DONE]"])]){
  const state=await consumeChatResponse(response,newChatResponseState(),observers);
  assert.equal(state.completionStatus,"interrupted");assert.equal(state.content,"kept");
 }
});
test("reasoning and zero-width text alone never produce a cacheable or healthy answer",async()=>{
 for(const reply of ["<think>hidden</think>","\u200b\u200c","prefix<think>unfinished"]){
  const outcome=classifyChatCompletion({reply,finishReason:"stop",streamed:true,receivedDone:true,reportedCost:0,actualModel:"free",expectedModel:"free"});
  assert.equal(outcome.status,"interrupted");assert.equal(outcome.cacheable,false);assert.equal(outcome.healthy,false);
  assert.equal((await consumeChatResponse(Response.json({reply}),newChatResponseState(),observers)).completionStatus,"interrupted");
 }
});
test("provider stream preserves the valid prefix and cost when later deltas are malformed",async()=>{
 const frames=[{choices:[{delta:{content:"kept"}}]},{choices:[{delta:{content:12}}]},
  {choices:[{finish_reason:"stop"}],usage:{cost:0.1}},"[DONE]"];
 const result=await consumeProviderStream(stream(frames).body,newProviderStreamState(),{onContent(){},onReasoning(){},shouldStop:()=>false});
 assert.equal(result.fullReply,"kept");assert.equal(result.finishReason,"error");assert.equal(result.providerUsage.cost,0.1);
});
test("duplicate usage frames are applied once and raw transport exceptions are not copied to chats",async()=>{
 const usage={type:"usage",usage:{model:"test/free",promptTokens:3,completionTokens:5,estimated:false}};
 let count=0;
 await consumeChatResponse(stream([usage,usage,"[DONE]"]),newChatResponseState(),{...observers,onUsage(){count++}});
 assert.equal(count,1);
 assert.doesNotMatch(chatFailureText(new Error("internal private data")),/internal|private/);
 assert.match(chatFailureText(new DOMException("sensitive","TimeoutError")),/zaman aşımı/);
});
