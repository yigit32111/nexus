import test from "node:test";
import assert from "node:assert/strict";
import {createDurableBrowserFixture} from "./browser-durable-fixture.mjs";
test("durable browser fixture preserves a single POST, account-scoped state and SSE-derived checkpoint",async()=>{
 const account="00000000-0000-4000-8000-000000000001",id="00000000-0000-4000-8000-000000000011",chats=[];
 const fixture=createDurableBrowserFixture(account,chats);
 assert.deepEqual(fixture.read(),{job:null,chat:null});
 fixture.replyWith(request=>{
  assert.equal(request.stream,true);
  assert.deepEqual(request.messages,[{role:"user",content:"fixture"}]);
  return new Response('data: {"type":"content","text":"42"}\n\ndata: [DONE]\n\n',{headers:{"Content-Type":"text/event-stream"}});
 });
 const running=await fixture.start({id,request:{stream:true},chat:{id:"chat",title:"Fixture",messages:[{id:"user",role:"user",content:"fixture"},{id,role:"assistant",content:"",serverTurnId:id,pendingTurn:true}]}});
 assert.equal(running.job.status,"running");
 assert.equal(running.chat.messages.at(-1).pendingTurn,true);
 const final=fixture.read();
 assert.equal(final.job.status,"completed");
 assert.equal(final.chat.user_id,account);
 assert.equal(final.chat.messages.at(-1).content,"42");
 assert.equal(final.chat.messages.at(-1).pendingTurn,false);
 assert.equal(fixture.starts,1);
 assert.deepEqual(fixture.read(),final);
 assert.deepEqual(chats,[final.chat]);
});

test("held completion remains running across repeated reads and releases exactly once",async()=>{
 const account="00000000-0000-4000-8000-000000000001",id="00000000-0000-4000-8000-000000000012",chats=[];
 const fixture=createDurableBrowserFixture(account,chats);
 fixture.holdCompletion();
 fixture.replyWith(()=>Response.json({reply:"recovered"}));
 const running=await fixture.start({id,request:{},chat:{id:"reload-chat",title:"Reload",messages:[{role:"user",content:"fixture"},{id,role:"assistant",serverTurnId:id,pendingTurn:true}]}});
 assert.equal(fixture.read().job.id,running.job.id);
 assert.equal(fixture.read().job.status,"running");
 assert.equal(chats[0].messages.at(-1).pendingTurn,true);
 fixture.releaseCompletion();
 const done=fixture.read();
 assert.equal(done.job.id,running.job.id);
 assert.equal(done.job.status,"completed");
 assert.equal(done.chat.messages.at(-1).content,"recovered");
 assert.equal(fixture.starts,1);
 assert.deepEqual(fixture.read(),done);
});
