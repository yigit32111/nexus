import {sanitizeCompletionStatus,transportCompletionStatus,type CompletionStatus} from "./completion-state.ts";
import {sanitizeMetrics,type ResponseMetrics} from "../core/response-metrics.ts";
import {sanitizeWebSources,type WebSource} from "../core/web-source.ts";
import {readSseData} from "../core/sse-data.ts";
import type {RagSource} from "../../types/nexus";
import {hasAssistantReply} from "./message-content.ts";
export class ChatRequestError extends Error {}
export class AutoUnavailableError extends ChatRequestError {}
export function chatFailureText(error:unknown){
 if(error instanceof ChatRequestError)return error.message;
 if(error instanceof Error&&error.name==="TimeoutError")return "Yanıt zaman aşımına uğradı. İstek otomatik tekrarlanmadı.";
 return "Yanıt alınamadı. Bağlantını ve sohbet geçmişini kontrol et.";
}
export type ChatResponseState={content:string;reasoning:string;ragSources:RagSource[];webSources:WebSource[];metrics?:ResponseMetrics;model?:string;completionStatus?:CompletionStatus;done:boolean;protocolError?:boolean};
export function newChatResponseState():ChatResponseState{return {content:"",reasoning:"",ragSources:[],webSources:[],done:false};}
type Observers={onUpdate:()=>void;onNotice:(text:string)=>void;onUsage:(model:string|undefined,metrics:ResponseMetrics)=>void};
const object=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==="object"&&!Array.isArray(value));
const modelId=(v:unknown)=>typeof v==="string"&&v.length<=180&&/^[a-zA-Z0-9._/-]+(?::[a-zA-Z0-9._-]+)?$/.test(v)?v:undefined;
function ragSources(value:unknown):RagSource[]{
 return Array.isArray(value)?value.slice(0,6).flatMap(x=>object(x)&&typeof x.fileName==="string"&&typeof x.snippet==="string"?[{...(typeof x.docId==="string"&&x.docId.length<=64?{docId:x.docId}:{}),fileName:x.fileName.slice(0,240),snippet:x.snippet.slice(0,2000)}]:[]):[];
}
function notice(value:unknown,observer:Observers){if(typeof value==="string")observer.onNotice(value.slice(0,300));}
function usage(value:unknown,state:ChatResponseState,observer:Observers){
 if(!object(value)||state.metrics)return;
 const metrics=sanitizeMetrics(value);
 state.model=modelId(value.model)??state.model;
 if(metrics){state.metrics=metrics;observer.onUsage(state.model,metrics);}
}
export function applyChatFrame(raw:string,state:ChatResponseState,observer:Observers){
 if(state.done)return;
 if(raw==="[DONE]"){state.done=true;return;}
 let frame:unknown;try{frame=JSON.parse(raw);}catch{state.protocolError=true;return;}
 if(!object(frame)){state.protocolError=true;return;}
 switch(frame.type){
  case "error":state.protocolError=true;break;
  case "response_model":state.model=modelId(frame.model)??state.model;break;
  case "completion_status":{
   const status=sanitizeCompletionStatus(frame.status);
   if(!status||(state.completionStatus&&state.completionStatus!==status)){state.protocolError=true;break;}
   state.completionStatus=status;break;
  }
  case "sources":state.ragSources=ragSources(frame.sources);break;
  case "web_sources":state.webSources=sanitizeWebSources(frame.sources);break;
  case "completion_notice":notice(frame.text,observer);break;
  case "reasoning":if(typeof frame.text==="string")state.reasoning+=frame.text;break;
  case "content":if(typeof frame.text==="string")state.content+=frame.text;else state.protocolError=true;break;
  case "usage":usage(frame.usage,state,observer);break;
  default:return;
 }
 observer.onUpdate();
}
export async function consumeChatResponse(response:Response,state:ChatResponseState,observer:Observers){
 if(!response.ok){
  const error:unknown=await response.json().catch(()=>null);
  const message=object(error)&&typeof error.error==="string"?error.error.slice(0,500):"İstek başarısız oldu.";
   if(object(error)&&error.code==="auto_unavailable")throw new AutoUnavailableError(message);
   throw new ChatRequestError(message);
 }
 const pdf=response.headers.get("X-Nexus-Pdf-Notice");
 if(pdf){try{observer.onNotice(decodeURIComponent(pdf));}catch{observer.onNotice("PDF kapsamı bilgisi okunamadı.");}}
 const type=response.headers.get("content-type")||"";
 if(type.includes("text/event-stream")&&response.body){
  for await(const frame of readSseData(response.body)){
   applyChatFrame(frame,state,observer);
   if(state.done)break;
  }
 }else if(type.includes("application/json")){
  const answer:unknown=await response.json();
  if(!object(answer))throw Error("Geçersiz model yanıtı.");
  state.content=typeof answer.reply==="string"?answer.reply:"";
  state.reasoning=typeof answer.reasoning==="string"?answer.reasoning:"";
  state.model=modelId(answer.model);
  state.completionStatus=sanitizeCompletionStatus(answer.completionStatus);
  if("completionStatus" in answer&&!state.completionStatus)state.protocolError=true;
  state.ragSources=ragSources(answer.ragSources);state.webSources=sanitizeWebSources(answer.webSources);
  usage(answer.usage,state,observer);notice(answer.completionNotice,observer);
  state.done=true;observer.onUpdate();
 }else throw Error("Desteklenmeyen yanıt biçimi.");
 state.completionStatus=transportCompletionStatus(state.completionStatus,state.done&&!state.protocolError);
 if(state.completionStatus==="complete"&&!hasAssistantReply(state.content))state.completionStatus="interrupted";
 return state;
}
