import type {Chat} from "../../types/nexus";
import type {CloudChat} from "./cloud-history";
import {conversationArea,messageConversationArea,validConversationArea} from "./conversation-area.ts";
import {localChatTime,remoteChatTime} from "./chat-timestamps.ts";
type Reader=Pick<Storage,"getItem">;
type Writer=Pick<Storage,"setItem"|"removeItem">;
type Decode=(value:unknown)=>Chat["messages"];
type Options={decode:Decode;uid:()=>string;now?:()=>number};
const CHAT_KEY="nexus_chats_v3";
export const chatStorageKey=(accountId:string)=>`${CHAT_KEY}_${accountId}`;
export const draftStorageKey=(accountId:string)=>`${chatStorageKey(accountId)}_drafts`;

export function readStoredChats(storage:Reader,key:string,{decode,uid,now=Date.now}:Options):Chat[]{
 try{
  const rows=JSON.parse(storage.getItem(key)??"[]");
  if(!Array.isArray(rows))return [];
  return rows.filter(row=>row&&typeof row==="object").map(row=>({
   id:String(row.id||uid()),title:String(row.title||"Yeni sohbet"),messages:decode(row.messages),
   area:validConversationArea(row.area)?row.area:messageConversationArea(row.messages)??(row.projectId?"work":"chat"),
   updatedAt:localChatTime(row.updatedAt,now()),
   cloudVersion:row.localReason==="recovered"?undefined:typeof row.cloudVersion==="string"||row.cloudVersion===null?row.cloudVersion:undefined,
   localReason:row.localReason==="conflict"||row.localReason==="recovered"?row.localReason:undefined,
   pinned:Boolean(row.pinned),archived:Boolean(row.archived),
   gemId:typeof row.gemId==="string"?row.gemId:undefined,projectId:typeof row.projectId==="string"?row.projectId:undefined,
  }));
 }catch{return [];}
}
export function storeChatDrafts(storage:Writer,accountId:string,drafts:ReadonlyMap<string,Chat>){
 try{
  if(drafts.size)storage.setItem(draftStorageKey(accountId),JSON.stringify([...drafts.values()]));
  else storage.removeItem(draftStorageKey(accountId));
  return true;
 }catch{return false;}
}
export function readCloudChat(row:CloudChat,decode:Decode,gemId?:string):Chat{
 return {id:row.id,title:row.title||"Yeni sohbet",messages:decode(row.messages),
  area:conversationArea({messages:Array.isArray(row.messages)?row.messages:[],projectId:row.project_id??undefined}),
  updatedAt:remoteChatTime(row.updated_at),cloudVersion:row.updated_at,
  pinned:Boolean(row.pinned),archived:Boolean(row.archived),gemId,projectId:row.project_id??undefined};
}
