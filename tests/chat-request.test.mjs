import test from "node:test";
import assert from "node:assert/strict";
import {buildChatRequest} from "../lib/chat/chat-request.ts";
import {DEFAULT_PREFS} from "../types/nexus.ts";
const msg=(id,role,content)=>({id,role,content,createdAt:1});
const fixture=()=>({activeChat:{id:"c",title:"c",messages:[],updatedAt:1,projectId:"p"},prefs:structuredClone(DEFAULT_PREFS),outgoing:[msg("intro","assistant","intro"),msg("u","user","hello"),msg("a","assistant","answer")],approvedMemory:[{id:"m",text:"preferred language",category:"Tercih",createdAt:1,approved:true}],area:"work",userId:"owner",requestModel:"model",requestModelInfo:{id:"model",name:"Model",free:false,vision:true,supportedParameters:["temperature"]},spendingChoice:"capped",planStatus:{accountId:"owner",plan:"pro",hasExtraCredits:true},extraAccount:"owner",semanticImageRouting:true,selectedFiles:[]});
test("chat wire contract retains selected model, history, account, project and attachments",()=>{
 const f=fixture();f.selectedFiles=[{name:"x.txt",type:"text/plain",dataUrl:"data:text/plain;base64,eA=="}];
 const b=buildChatRequest(f);
 assert.deepEqual(b.messages,[{role:"user",content:"hello"},{role:"assistant",content:"answer"}]);
 assert.equal(b.chatId,"c");assert.equal(b.projectId,"p");assert.equal(b.model,"model");
 assert.equal(b.useExtra,true);assert.equal(b.modelSupportsVision,true);assert.equal(b.modelSupportsTemperature,true);
 assert.equal(b.preferences.cloudMemoryAccountId,"owner");assert.equal(b.preferences.chatSpendingPreference,"capped");assert.equal(b.preferences.workspaceArea,"work");
 assert.equal(b.semanticImageRouting,true);assert.equal(b.attachments,f.selectedFiles);
 assert.equal(b.memory,"");assert.equal(b.preferences.webSearch,false);assert.equal(b.preferences.codeExecution,false);
});
test("extra credits remain account and model scoped",()=>{
 const f=fixture();
 assert.equal(buildChatRequest({...f,extraAccount:"other"}).useExtra,false);
 assert.equal(buildChatRequest({...f,planStatus:{...f.planStatus,accountId:"other"}}).useExtra,false);
 assert.equal(buildChatRequest({...f,requestModelInfo:{...f.requestModelInfo,free:true}}).useExtra,false);
 assert.equal(buildChatRequest({...f,requestModelInfo:undefined}).modelSupportsTemperature,true);
 assert.equal(buildChatRequest({...f,requestModelInfo:{...f.requestModelInfo,supportedParameters:["top_p"]}}).modelSupportsTemperature,false);
});
test("workspace, memory, voice and cache flags preserve previous behavior",()=>{
 const f=fixture();f.activeChat={...f.activeChat,projectId:undefined};f.prefs={...f.prefs,cloudMemory:false,memoryMode:"hybrid",webAccess:true};
 const chat=buildChatRequest({...f,area:"chat",opts:{liveVoice:true,voiceLanguage:"tr-TR",quickRefine:true}});
 assert.equal(chat.projectId,undefined);assert.equal(chat.memory,"• [Tercih] preferred language");
 assert.equal(chat.preferences.webAccess,false);assert.equal(chat.preferences.liveVoice,true);assert.equal(chat.preferences.voiceLanguage,"tr-TR");assert.equal(chat.preferences.skipResponseCache,true);
 const work=buildChatRequest({...f,prefs:{...f.prefs,cloudMemory:true},opts:{voiceLanguage:"tr-TR"}});
 assert.equal(work.memory,"");assert.equal(work.preferences.webAccess,true);assert.equal(work.preferences.voiceLanguage,undefined);assert.equal(work.preferences.skipResponseCache,false);
});
