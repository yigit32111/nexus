import type {Chat,Prefs} from "../../types/nexus";
import type {CloudChat} from "./cloud-history";
import {conversationArea,messageConversationArea,validConversationArea} from "./conversation-area.ts";
import {messageText} from "./message-content.ts";
import {normalizeAppearance} from "../core/appearance.ts";
import {localChatTime,remoteChatTime} from "./chat-timestamps.ts";
type Reader=Pick<Storage,"getItem">;
type Writer=Pick<Storage,"setItem"|"removeItem">;
type Decode=(value:unknown)=>Chat["messages"];
type Options={decode:Decode;uid:()=>string;now?:()=>number};
const CHAT_KEY="nexus_chats_v3";
export const chatStorageKey=(accountId:string)=>`${CHAT_KEY}_${accountId}`;
export const draftStorageKey=(accountId:string)=>`${chatStorageKey(accountId)}_drafts`;

export function readStoredChats(storage:Reader,key:string,options:Options):Chat[]{
 try{
  const rows=JSON.parse(storage.getItem(key)??"[]");
  if(!Array.isArray(rows))return [];
  return rows.filter(row=>row&&typeof row==="object").map(row=>decodeStoredChat(row,options));
 }catch{return [];}
}

function decodeStoredChat(row:Record<string,unknown>,{decode,uid,now=Date.now}:Options):Chat{
  return {
   id:String(row.id||uid()),title:String(row.title||"Yeni sohbet"),messages:decode(row.messages),
   area:validConversationArea(row.area)?row.area:messageConversationArea(row.messages)??(row.projectId?"work":"chat"),
   updatedAt:localChatTime(row.updatedAt,now()),
   pendingImport:row.pendingImport===true && row.cloudVersion===undefined && !row.localReason?true:undefined,
   cloudVersion:row.localReason==="recovered"?undefined:typeof row.cloudVersion==="string"||row.cloudVersion===null?row.cloudVersion:undefined,
   localReason:row.localReason==="conflict"||row.localReason==="recovered"?row.localReason:undefined,
   pinned:Boolean(row.pinned),archived:Boolean(row.archived),
   gemId:typeof row.gemId==="string"?row.gemId:undefined,projectId:typeof row.projectId==="string"?row.projectId:undefined,
  };
}

const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==="object"&&!Array.isArray(value);

// Only display settings can be restored from a file. Never apply spending,
// model, memory, provider or tool permissions from backup data.
export function backupAppearance(value:unknown):Pick<Partial<Prefs>,"theme"|"appearance">{
  if(!record(value))return {};
  const theme=value.theme==="dark"||value.theme==="light"?value.theme:undefined;
  const appearance=record(value.appearance)?normalizeAppearance(value.appearance):undefined;
  return {...(theme?{theme}:{}),...(appearance?{appearance}:{})};
}

export function portableMessage(message:Chat["messages"][number]){
  const copy={...message,content:messageText(message)};
  delete copy.reasoning;
  delete copy.pendingTurn;
  delete copy.serverTurnId;
  return copy;
}

// Validate the entire file before changing history. Legacy exports can omit
// accountId, but a supplied account must always match the active session.
export function decodeChatBackup(value:unknown,account:string,options:Options){
  if(!account||!record(value)||!Array.isArray(value.chats))throw Error("Invalid chat backup");
  if(value.accountId!==undefined && value.accountId!==account)return {error:"account"} as const;
  const seen=new Set<string>();
  const chats=value.chats.map((row:unknown)=>{
    if(!record(row)||typeof row.id!=="string"||!row.id.trim()||seen.has(row.id)||
       typeof row.title!=="string"||!Array.isArray(row.messages))throw Error("Invalid chat");
    seen.add(row.id);
    const ids=new Set<string>();
    for(const message of row.messages){
      if(!record(message)||(message.role!=="user"&&message.role!=="assistant")||
         typeof message.content!=="string"||typeof message.id!=="string"||
         !message.id.trim()||ids.has(message.id))throw Error("Invalid message");
      ids.add(message.id);
    }
    // Treat every addition as an insert. A historical revision must never
    // authorize an update, or make a missing remote row look like a deletion.
    const chat=decodeStoredChat(row,options);
    return {...chat,cloudVersion:undefined,localReason:undefined,pendingImport:true as const,
      messages:chat.messages.map(portableMessage)};

  });
  return {chats,appearance:backupAppearance(value.prefs)} as const;
}

export function mergeChatBackup(current:Chat[],incoming:Chat[],removed:ReadonlySet<string>){
  const existing=new Set(current.map(chat=>chat.id));
  const additions=incoming.filter(chat=>!existing.has(chat.id)&&!removed.has(chat.id));
  return additions.length?[...additions,...current]:current;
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
