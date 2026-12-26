import {retainUnsentShell,type ComposerDraft} from "./composer-drafts.ts";
import {cloudSupersedesTurnDraft} from "./resumable-turn.ts";
import {recoverConflictChat} from "./history-deletion.ts";
import type {Chat,Prefs} from "../../types/nexus";
import type {CloudChat} from "./cloud-history";
import {conversationArea,messageConversationArea,validConversationArea} from "./conversation-area.ts";
import {messageText} from "./message-content.ts";
import {normalizeAppearance} from "../core/appearance.ts";
import {localChatTime,remoteChatTime} from "./chat-timestamps.ts";
type Reader=Pick<Storage,"getItem">;
type Writer=Pick<Storage,"setItem"|"removeItem">;
type Decode=(value:unknown)=>Chat["messages"];
type Options={decode:Decode;uid:()=>string;now?:()=>number;pending?:Set<string>};
const CHAT_KEY="nexus_chats_v3";
export const chatStorageKey=(accountId:string)=>`${CHAT_KEY}_${accountId}`;
export const draftStorageKey=(accountId:string)=>`${chatStorageKey(accountId)}_drafts`;

export function readStoredChats(storage:Reader,key:string,options:Options):Chat[]{
 try{
  const rows=JSON.parse(storage.getItem(key)??"[]");
  if(!Array.isArray(rows))return [];
  return rows.filter(row=>row&&typeof row==="object").map(row=>{
    const chat=decodeStoredChat(row,options);
    if(row.pendingWrite===true)options.pending?.add(chat.id);
    return chat;
  });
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

// Store the write marker with the content in one atomic localStorage update.
// The marker never becomes a Chat field, export property or cloud column.
export function serializeChatCache(rows:readonly Chat[],drafts:ReadonlyMap<string,Chat>){
 return JSON.stringify(rows.map(chat=>drafts.has(chat.id)&&!chat.localReason
  ?{...chat,pendingWrite:true}:chat));
}

function sameSavedContent(a:Chat,b:Chat){
 return a.title===b.title&&!!a.archived===!!b.archived&&!!a.pinned===!!b.pinned&&
  a.projectId===b.projectId&&conversationArea(a)===conversationArea(b)&&
  a.messages.length===b.messages.length&&a.messages.every((m,i)=>{
   const other=b.messages[i];
   return m.id===other.id&&m.role===other.role&&m.content===other.content&&
    m.imageAssetId===other.imageAssetId&&m.imageUrl===other.imageUrl&&m.feedback===other.feedback&&
    m.memoryExcluded===other.memoryExcluded&&m.reasoning===other.reasoning&&
    JSON.stringify(m.attachments??[])===JSON.stringify(other.attachments??[]);
  });
}

export function restoreChatCache(cache:Chat[],session:Chat[],pending:ReadonlySet<string>,cloud:Chat[],
 complete:boolean,composers:ReadonlyMap<string,ComposerDraft>,uid:()=>string){
 const rows=new Map(cloud.map(c=>[c.id,c]));
 const local=new Map(cache.map(c=>[c.id,c]));
 const drafts=new Map<string,Chat>();
 const missing=new Set<string>();
 for(const chat of session){
  const cached=local.get(chat.id);
  if(cached?.localReason!=="conflict"&&!(cached&&pending.has(chat.id)&&cached.updatedAt>chat.updatedAt))local.set(chat.id,chat);
  drafts.set(chat.id,chat);
 }
 for(const chat of local.values()){
  const id=chat.id,remote=rows.get(id);
  const queued=drafts.has(id)||pending.has(id)||chat.pendingImport;
  drafts.delete(id);
  if(chat.localReason==="recovered"){rows.set(id,chat);continue;}
  const deleted=complete&&!remote&&chat.cloudVersion!==undefined;
  if(deleted)missing.add(id);
  if(remote&&(cloudSupersedesTurnDraft(remote,chat)||
    ((queued||chat.localReason==="conflict")&&sameSavedContent(chat,remote))))continue;
  // An old browser cache has no marker. Rescue unsynced text without
  // inferring permission to overwrite the server or revive a deleted row.
  const legacy=!queued&&chat.messages.some(m=>m.id!=="intro")&&
   (remote?chat.updatedAt>remote.updatedAt&&!sameSavedContent(chat,remote):complete&&chat.cloudVersion===undefined);
  if(chat.localReason==="conflict"||legacy||(queued&&(deleted||remote&&remote.cloudVersion!==chat.cloudVersion))){
   const copy=recoverConflictChat(chat,uid());
   rows.set(copy.id,copy);
  }else if(queued){
   drafts.set(id,chat);
   rows.set(id,chat);
  }else if(!remote&&(!complete||retainUnsentShell(chat,composers))){
   rows.set(id,chat);
  }
 }
 return {rows,drafts,missing};
}
