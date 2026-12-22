import {APP_VERSION} from "../core/app-version.ts";
import {backupAppearance,portableMessage} from "./browser-storage.ts";
import type {Chat,Message,Prefs} from "../../types/nexus";
import {withoutInlineWebCitations,resolveWebCitations} from "../core/inline-web-citations.ts";
import {sanitizeWebSources} from "../core/web-source.ts";
import {hasMessageText,isIntroduction,messageText} from "./message-content.ts";
export function serializeChatMarkdown(messages:readonly Message[],language:"tr"|"en"="tr"):string{
 return messages.flatMap((m,index)=>{
  if(isIntroduction(m,index))return [];
  const sources=sanitizeWebSources(m.webSources);
  const content=messageText(m);
  if(m.role==="assistant"&&!hasMessageText(content)&&!sources.length)return [];
  const body=m.role==="assistant"?resolveWebCitations(withoutInlineWebCitations(content,sources.length),sources,language):content;
  const bibliography=sources.length?"\n\n### "+(language==="en"?"Web sources":"Web kaynakları")+"\n"+sources.map((s,i)=>`[${i+1}] ${s.title} — ${s.url}`).join("\n"):"";
  return `## ${m.role==="user"?(language==="en"?"You":"Sen"):"NEXUS"}\n\n${body}${bibliography}`;
 }).join("\n\n---\n\n");
}
export const backupFilename = `nexus-${APP_VERSION}-yedek.json`;
export function serializeAccountBackup(accountId:string,chats:readonly Chat[],prefs:Prefs):string{
 const history=chats.map(chat=>{
  const copy={...chat,messages:chat.messages.map(portableMessage)};
  delete copy.cloudVersion;
  delete copy.localReason;
  delete copy.pendingImport;
  return copy;
 });
 return JSON.stringify({app:"NEXUS AI",version:APP_VERSION,accountId,chats:history,prefs:backupAppearance(prefs)},null,2);
}
export function downloadChatFile(content:string,type:string,filename:string){
 const url=URL.createObjectURL(new Blob([content],{type}));
 try{
  const a=document.createElement("a");
  a.href=url;a.download=filename;a.click();
 }finally{URL.revokeObjectURL(url);}
}
