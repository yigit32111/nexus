import type {Chat} from "../../types/nexus";
type CloudKnown=Pick<Chat,"id"|"cloudVersion"|"localReason">;
// A recovered copy has a new local identity; the source row's cloud version
// cannot be used as evidence that this new copy ever existed remotely.
export function recoverConflictChat(chat:Chat,newId:string):Chat{
 return {...chat,id:newId,title:`Yerel kopya: ${chat.title}`,localReason:"recovered",cloudVersion:undefined,pendingImport:undefined};
}
export function confirmedMissingChats(local:readonly CloudKnown[],remote:ReadonlySet<string>,complete:boolean):string[]{
 if(!complete)return [];
 return local.filter(c=>c.localReason!=="recovered"&&c.cloudVersion!==undefined&&!remote.has(c.id)).map(c=>c.id);
}
export function removeConfirmedChats(chats:Chat[],missing:ReadonlySet<string>):Chat[]{
 if(!missing.size)return chats;
 const next=chats.filter(c=>!missing.has(c.id)||c.cloudVersion===undefined||c.localReason==="recovered");
 return next.length===chats.length?chats:next;
}
export function validCompleteChatIndex(rows:readonly unknown[],account:string,exactCount:number){
 if(rows.length!==exactCount)return null;
 const ids=new Set<string>();
 for(const value of rows){
  if(!value||typeof value!=="object")return null;
  const r=value as {id?:unknown;user_id?:unknown;updated_at?:unknown};
  if(typeof r.id!=="string"||!r.id||ids.has(r.id)||r.user_id!==account||!(r.updated_at===null||typeof r.updated_at==="string"&&Number.isFinite(Date.parse(r.updated_at))))return null;
  ids.add(r.id);
 }
 return ids;
}

export function recoverMissingEdits(chats:Chat[],missing:ReadonlySet<string>,pending:ReadonlySet<string>,uid:()=>string){
 if(!missing.size)return chats;
 return removeConfirmedChats(chats.map(chat=>missing.has(chat.id)&&chat.cloudVersion!==undefined&&
  (pending.has(chat.id)||chat.localReason==="conflict")?recoverConflictChat(chat,uid()):chat),missing);
}
