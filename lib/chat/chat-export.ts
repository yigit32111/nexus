import type {Chat,Message,Prefs} from "../../types/nexus";
import {withoutInlineWebCitations,resolveWebCitations} from "../core/inline-web-citations.ts";
import {sanitizeWebSources} from "../core/web-source.ts";
import {hasMessageText,isIntroduction,messageText} from "./message-content.ts";
export function serializeChatMarkdown(messages:readonly Message[]):string{
 return messages.flatMap((m,index)=>{
  if(isIntroduction(m,index))return [];
  const sources=sanitizeWebSources(m.webSources);
  const content=messageText(m);
  if(m.role==="assistant"&&!hasMessageText(content)&&!sources.length)return [];
  const body=m.role==="assistant"?resolveWebCitations(withoutInlineWebCitations(content,sources.length),sources):content;
  const bibliography=sources.length?"\n\n### Web kaynakları\n"+sources.map((s,i)=>`[${i+1}] ${s.title} — ${s.url}`).join("\n"):"";
  return `## ${m.role==="user"?"Sen":"NEXUS"}\n\n${body}${bibliography}`;
 }).join("\n\n---\n\n");
}
export function serializeAccountBackup(accountId:string,chats:readonly Chat[],prefs:Prefs):string{
 return JSON.stringify({app:"NEXUS AI",version:"6.5.0",accountId,chats,prefs},null,2);
}
export function downloadChatFile(content:string,type:string,filename:string){
 const url=URL.createObjectURL(new Blob([content],{type}));
 try{
  const a=document.createElement("a");
  a.href=url;a.download=filename;a.click();
 }finally{URL.revokeObjectURL(url);}
}
