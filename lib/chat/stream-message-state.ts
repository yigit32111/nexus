import type {Message,AttachmentMeta} from "../../types/nexus";
import type {ChatResponseState} from "./response-transport";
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
 return messages.filter(m=>m.role==="user"||(m.id!=="intro"&&m.content.replace(/[\u200B-\u200D\uFEFF]/g,"").trim().length>0)).slice(-50).map(m=>({role:m.role,content:m.content}));
}
