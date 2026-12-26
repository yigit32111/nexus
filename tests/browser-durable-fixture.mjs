import assert from "node:assert/strict";
import {consumeChatResponse,newChatResponseState} from "../lib/chat/response-transport.ts";
import {streamMessagePatch,wireChatMessages} from "../lib/chat/stream-message-state.ts";
import {validTurnId,validTurnChatId} from "../lib/chat/resumable-turn.ts";

// Synthetic test-only server state. No external fetch, credentials or provider calls.
// Reuse the production parser for the inference response, but do not claim that
// this mock verifies the database RPCs or an authenticated production session.
export function createDurableBrowserFixture(account,chats){
 let handler=null,latest={job:null,chat:null},terminal=null,starts=0,reads=0,held=false;
 const persist=chat=>{
  const i=chats.findIndex(row=>row.id===chat.id&&row.user_id===account);
  if(i<0)chats.push(chat);else chats[i]=chat;
 };
 return {
  get starts(){return starts;},
  get reads(){return reads;},
  holdCompletion(){held=true;},
  releaseCompletion(){held=false;},
  replyWith(next){handler=next;},
  read(){
   reads++;
   if(terminal&&!held){latest=terminal;terminal=null;persist(latest.chat);}
   return latest;
  },
  async start(body){
   starts++;
   assert.ok(handler,"Unexpected durable inference request");
   assert.ok(validTurnId(body.id)&&validTurnChatId(body.chat?.id));
   assert.ok(body.request&&typeof body.request==="object");
   assert.equal(latest.job?.status==="running",false,"Overlapping synthetic turns");
   assert.equal("messages" in body.request,false,"history should travel only once");
   const pending=body.chat.messages.at(-1);
   assert.equal(pending.id,body.id);
   assert.equal(pending.role,"assistant");
   assert.equal(pending.serverTurnId,body.id);
   assert.equal(pending.pendingTurn,true);
   const prior=chats.find(row=>row.id===body.chat.id&&row.user_id===account);
   const time=Math.max(Date.now(),(Date.parse(prior?.updated_at)||0)+1);
   const job={id:body.id,chat_id:body.chat.id,status:"running",expires_at:new Date(time+220000).toISOString()};
   const chat={id:body.chat.id,user_id:account,title:body.chat.title,project_id:body.chat.projectId??null,pinned:!!body.chat.pinned,archived:!!body.chat.archived,updated_at:new Date(time).toISOString(),messages:structuredClone(body.chat.messages)};
   const request={...body.request,chatId:body.chat.id,projectId:body.chat.projectId??undefined,attachments:[],messages:wireChatMessages(chat.messages.slice(0,-1)),stream:true};
   const response=await handler(request);
   assert.ok(response instanceof Response);
   let status,patch;
   if(response.status===204&&response.headers.get("X-Nexus-Tool-Intent")==="image"&&response.headers.get("X-Nexus-Tool-Dispatch")==="client_image"){
    status="image";patch={content:"Görsel oluşturmak için isteği Çalışma modunda yeniden gönder.",completionStatus:"interrupted"};
   }else{
    const state=newChatResponseState();
    let notice;
    await consumeChatResponse(response,state,{onUpdate(){},onNotice(text){notice=text;},onUsage(){}});
    patch={...streamMessagePatch(state,true),...(notice?{turnNotice:notice}:{})};
    status=patch.completionStatus==="interrupted"?"interrupted":"completed";
   }
   latest={job,chat};persist(chat);
   terminal={job:{...job,status},chat:{...chat,updated_at:new Date(time+1).toISOString(),messages:chat.messages.map(m=>m.id===body.id?{...m,...patch,pendingTurn:false}:m)}};
   return latest;
  }
 };
}
