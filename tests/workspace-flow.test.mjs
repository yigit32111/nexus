import test from "node:test";
import assert from "node:assert/strict";
import {composerActions} from "../lib/chat/workspace-composer.ts";
import {createWorkspaceStream} from "../lib/chat/workspace-stream.ts";
import {handleStreamFailure} from "../lib/chat/workspace-errors.ts";
import {AutoUnavailableError} from "../lib/chat/response-transport.ts";

function composer(input, editingMessageId=null) {
  const sent=[], notices=[], edited=[];
  const options = {
    activeChat:{messages:[{role:"user",id:"u",content:"original"},{role:"assistant",id:"a"}]},
    activeId:"chat-1", userId:"account-1", busy:false, area:"chat", files:[],
    recovery:{assistantId:"a"}, textareaRef:{current:null}, forwardWorkDraft:{current:null},
    composer:{input,editingMessageId,startEdit:m=>edited.push(m.id)},
    setNotice:m=>notices.push(m), send:(...args)=>sent.push(args),
    setModelPickerOpen:open=>edited.push(open),
  };
  return {options,sent,notices,edited,...composerActions(options)};
}

test("composer preserves a Work request and never submits a missing file or stale edit",()=>{
  const work=composer("Create flashcards for cells");
  work.submitComposer();
  assert.deepEqual(work.options.forwardWorkDraft.current,{id:"chat-1",text:work.options.composer.input});
  assert.equal(work.sent.length,0);
  const file=composer("file");
  file.options.composer.needsFiles=true;
  file.submitComposer();
  assert.deepEqual(file.sent,[]);
  const stale=composer("edit","missing");
  stale.submitComposer();
  assert.deepEqual(stale.sent,[]);
  assert.equal(stale.notices.length,1);
  const edit=composer("edit","u");
  edit.submitComposer();
  assert.deepEqual(edit.sent,[[undefined,{editIndex:0}]]);
});

test("manual recovery edits locally, Auto retries only the requested turn and preserves unrelated drafts",()=>{
  const manual=composer("");
  manual.recoverTurn(true);
  assert.deepEqual(manual.edited,["u",true]);
  assert.deepEqual(manual.sent,[]);
  const auto=composer("original");
  auto.recoverTurn(false);
  assert.deepEqual(auto.sent,[["original",{continuationModel:"auto",regenerateFrom:[auto.options.activeChat.messages[0]]}]]);
  const other=composer("unrelated");
  other.recoverTurn(false);
  assert.equal(other.sent.length,0);
  assert.equal(other.notices.length,1);
});

function streamFixture() {
  const assistant={id:"a",role:"assistant",content:""};
  const other={id:"other",messages:[assistant]};
  let chats=[{id:"target",title:"Yeni sohbet",messages:[assistant]},other];
  const effects=[], notices=[], voice=[], snapshots=[];
  const history={
    setChats:apply=>{chats=apply(chats);snapshots.push(chats[0].messages[0]);},
    updateChat:(id,apply)=>{chats=chats.map(c=>c.id===id?apply(c):c);},
  };
  const options={
    targetChatId:"target",assistantId:"a",userText:"draft",requestModel:"auto",
    controller:new AbortController(), history, opts:{liveVoice:true,onVoiceProgress:text=>voice.push(text)},
    restoreAttachments:()=>effects.push("restore"), offerRecovery:()=>effects.push("recover"),
    setNotice:text=>notices.push(text), recordUsage:()=>effects.push("usage"),
  };
  const stream=createWorkspaceStream(options);
  return {stream,other,effects,notices,voice,snapshots,chats:()=>chats,
    fail:(error,aborted=false)=>handleStreamFailure({...options,stream,error,aborted,updateChat:history.updateChat})};
}

test("stream publishes immutable partials and final UTF-8 text only to its target conversation",async()=>{
  const f=streamFixture();
  const frames=[{type:"content",text:"İlk "},{type:"content",text:"parça"},{type:"completion_status",status:"complete"}];
  const body=frames.map(frame=>"data: "+JSON.stringify(frame)+"\n\n").join("")+"data: [DONE]\n\n";
  await f.stream.consume(new Response(body,{headers:{"content-type":"text/event-stream"}}));
  assert.deepEqual(f.voice,["İlk ","İlk parça"]);
  assert.equal(f.snapshots[0].content,"İlk ");
  assert.equal(f.chats()[0].messages[0].content,"İlk parça");
  assert.equal(f.chats()[0].messages[0].completionStatus,"complete");
  assert.equal(f.chats()[0].title,"draft");
  assert.equal(f.chats()[1],f.other);
  assert.deepEqual(f.effects,[]);
});

test("stop removes empty placeholders, keeps partials and never touches another chat",()=>{
  for(const text of ["","partial"]){
    const f=streamFixture();
    f.stream.state.content=text;
    f.fail(new Error("cancelled"),true);
    const messages=f.chats()[0].messages;
    if(text){
      assert.equal(messages[0].completionStatus,"stopped");
      assert.equal(messages[0].content,text);
    } else assert.deepEqual(messages,[]);
    assert.equal(f.chats()[1],f.other);
    assert.deepEqual(f.effects,[]);
  }
});

test("only empty Auto failures offer recovery and restore attachments",async()=>{
  const f=streamFixture();
  const error=await f.stream.consume(Response.json({error:"unavailable",code:"auto_unavailable"},{status:503})).catch(e=>e);
  assert.ok(error instanceof AutoUnavailableError);
  f.fail(error);
  assert.deepEqual(f.effects,["restore","recover"]);
  assert.equal(f.chats()[0].messages[0].completionStatus,"interrupted");
  const partial=streamFixture();
  partial.stream.state.content="saved";
  partial.fail(error);
  assert.deepEqual(partial.effects,[]);
  assert.equal(partial.chats()[0].messages[0].content,"saved");
});

test("failed streams restore files exactly once if no visible reply was delivered",()=>{
  for(const body of ["","   ","\u200B","<think>partial","<think>hidden</think>","Visible<think>unfinished"]){
    const f=streamFixture();
    f.stream.state.content=body;
    f.fail(new Error("disconnected"));
    const visible=body.startsWith("Visible");
    assert.deepEqual(f.effects,visible?[]:["restore"]);
    const reply=f.chats()[0].messages[0];
    assert.equal(reply.completionStatus,"interrupted");
    if(visible)assert.equal(reply.content,body);
    else assert.match(reply.content,/İstek tamamlanamadı/);
    assert.equal(f.chats()[1],f.other);
  }
});
