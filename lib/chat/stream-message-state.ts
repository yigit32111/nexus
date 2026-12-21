import type {Message,AttachmentMeta} from "../../types/nexus";
import type {ChatResponseState} from "./response-transport";
import {hasMessageText,isIntroduction,messageText} from "./message-content.ts";
export const ATTACHMENT_PROMPT="Eklediğim dosyaları incele ve açıkla.";
type OutgoingInput={history:Message[];regenerateFrom?:Message[];editIndex?:number;rawContent:string;attachments:AttachmentMeta[];uid:()=>string;now:()=>number};
export function prepareOutgoingTurn(input:OutgoingInput){
 const {history,regenerateFrom,editIndex,rawContent,attachments,uid,now}=input;
 const userText=rawContent||ATTACHMENT_PROMPT;
 const outgoing=regenerateFrom??[
  ...(editIndex===undefined?history:history.slice(0,editIndex)),
  {id:uid(),role:"user" as const,content:editIndex===undefined?userText:rawContent,createdAt:now(),attachments},
 ];
 return {outgoing,userText};
}
export function streamMessagePatch(state:ChatResponseState,final=false):Partial<Message>{
 return {content:state.content,reasoning:state.reasoning,
  ragSources:state.ragSources.length?state.ragSources:undefined,
  webSources:state.webSources.length?state.webSources:undefined,
  modelId:state.model,metrics:state.metrics,
  ...(final?{completionStatus:state.completionStatus}:{}),
 };
}
export function wireChatMessages(messages:readonly Message[]){
 const rows:Pick<Message,"role"|"content">[]=[];
 for(let index=messages.length-1;index>=0 && rows.length<50;index--){
  const message=messages[index];
  if(isIntroduction(message,index))continue;
  const content=messageText(message);
  if(message.role==="user"||hasMessageText(content))rows.push({role:message.role,content});
 }
 return rows.reverse();
}
