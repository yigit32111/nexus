import test from "node:test";
import assert from "node:assert/strict";
import {prepareOutgoingTurn,streamMessagePatch,wireChatMessages,ATTACHMENT_PROMPT} from "../lib/chat/stream-message-state.ts";
const msg=(id,role,content)=>({id,role,content,createdAt:1});
const history=[msg("intro","assistant","Hello"),msg("first","user","Original"),msg("answer","assistant","Answer")];
const input={history,rawContent:"New",attachments:[],uid:()=>"next",now:()=>2};
test("outgoing turn retains normal history, supports attachment-only messages and preserves regeneration",()=>{
 const normal=prepareOutgoingTurn(input);
 assert.deepEqual(normal.outgoing,[...history,msg("next","user","New")].map((m,i)=>i===3?{...m,createdAt:2,attachments:[]}:m));
 const file=prepareOutgoingTurn({...input,rawContent:"",attachments:[{name:"x",type:"text/plain"}]});
 assert.equal(file.userText,ATTACHMENT_PROMPT);assert.equal(file.outgoing.at(-1).content,ATTACHMENT_PROMPT);
 assert.equal(file.outgoing.at(-1).attachments.length,1);
 assert.equal(prepareOutgoingTurn({...input,regenerateFrom:history}).outgoing,history);
});
test("editing drops downstream messages and retains the current edit text",()=>{
 const edit=prepareOutgoingTurn({...input,editIndex:1});
 assert.equal(edit.outgoing.length,2);assert.equal(edit.outgoing[0],history[0]);assert.equal(edit.outgoing[1].content,"New");
 assert.equal(prepareOutgoingTurn({...input,editIndex:1,rawContent:""}).outgoing[1].content,"");
});
test("wire history omits introductions and empty assistant replies and stays bounded",()=>{
 const rows=wireChatMessages([history[0],msg("blank","assistant"," \u200b "),...Array.from({length:55},(_,i)=>msg(String(i),"user",String(i)))]);
 assert.equal(rows.length,50);assert.deepEqual(rows[0],{role:"user",content:"5"});assert.equal(rows.at(-1).content,"54");
});
test("stream patch snapshots primitive fields and only marks completion on final update",()=>{
 const state={content:"part",reasoning:"r",ragSources:[],webSources:[],model:"fixture",completionStatus:"length",done:false};
 const first=streamMessagePatch(state);state.content="part two";
 assert.equal(first.content,"part");assert.equal(first.completionStatus,undefined);assert.equal(first.ragSources,undefined);
 assert.equal(streamMessagePatch(state,true).completionStatus,"length");
 assert.equal(streamMessagePatch(state,true).content,"part two");
});
