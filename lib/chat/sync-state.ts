import type {Chat} from "../../types/nexus";
import type {CloudChat} from "./cloud-history";
import {conversationArea,persistConversationArea} from "./conversation-area.ts";
import {localChatTime,remoteChatTime} from "./chat-timestamps.ts";

export function sameLocalDraft(left:Chat,right:Chat){
 return left===right||(left.title===right.title&&left.messages===right.messages&&
  left.updatedAt===right.updatedAt&&left.pinned===right.pinned&&left.archived===right.archived&&
  conversationArea(left)===conversationArea(right)&&left.projectId===right.projectId&&left.gemId===right.gemId&&left.localReason===right.localReason);
}
export function planChatWrites(chats:readonly Chat[],dirtyIds:ReadonlySet<string>,accountId:string,now=Date.now()){
 return chats.filter(c=>dirtyIds.has(c.id)&&!c.localReason&&!c.messages.some(m=>m.pendingTurn===true)).map(c=>({
  snapshot:c,expected:c.cloudVersion,values:{
   id:c.id,user_id:accountId,title:c.title.slice(0,100),messages:persistConversationArea(c.messages,conversationArea(c)),
   pinned:Boolean(c.pinned),archived:Boolean(c.archived),project_id:c.projectId||null,
   updated_at:new Date(localChatTime(c.updatedAt,now)).toISOString(),
  }
 }));
}
export type ChatWriteAcknowledgement={previous:string|null|undefined;saved:string};
export function resolveChatWriteVersion(expected:string|null|undefined,acknowledged:ChatWriteAcknowledgement|undefined){
 return acknowledged&&acknowledged.previous===expected?acknowledged.saved:expected;
}
export function acknowledgeChatDraft(draft:Chat|undefined,snapshot:Chat,version:string):Chat|undefined{
 if(!draft||sameLocalDraft(draft,snapshot))return undefined;
 return {...draft,...(draft.pendingImport?{pendingImport:undefined}:{}),cloudVersion:version};
}
type MergeScope={
 accountId:string;removed:ReadonlySet<string>;dirty:ReadonlySet<string>;conflicts:ReadonlySet<string>;
};
export function mergeRemoteChatRows(current:Chat[],rows:readonly CloudChat[],scope:MergeScope,decode:(row:CloudChat,gemId?:string)=>Chat):Chat[]{
 const merged=new Map(current.map(chat=>[chat.id,chat]));
 let changed=false;
 for(const row of rows){
  if(!row||typeof row.id!=="string"||!row.id||row.user_id!==scope.accountId||scope.removed.has(row.id)||scope.dirty.has(row.id)||scope.conflicts.has(row.id))continue;
  const local=merged.get(row.id);
  // Match readCloudChat's timestamp semantics before decoding the potentially large messages.
  const updatedAt=remoteChatTime(row.updated_at);
  if(!Number.isFinite(updatedAt)||(local&&updatedAt<=local.updatedAt))continue;
  const remote=decode(row,local?.gemId);
  if(!Number.isFinite(remote.updatedAt)||(local&&remote.updatedAt<=local.updatedAt))continue;
  merged.set(row.id,remote);changed=true;
 }
 return changed?[...merged.values()].sort((a,b)=>b.updatedAt-a.updatedAt):current;
}
