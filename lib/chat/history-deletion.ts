import type {Chat} from "../../types/nexus";
type CloudKnown={id:string;cloudVersion?:string|null};
export function confirmedMissingChats(local:readonly CloudKnown[],remote:ReadonlySet<string>,complete:boolean):string[]{
 if(!complete)return [];
 return local.filter(c=>c.cloudVersion!==undefined&&!remote.has(c.id)).map(c=>c.id);
}
export function removeConfirmedChats(chats:Chat[],missing:ReadonlySet<string>):Chat[]{
 if(!missing.size)return chats;
 const next=chats.filter(c=>!missing.has(c.id)||c.cloudVersion===undefined);
 return next.length===chats.length?chats:next;
}
export function validCompleteChatIndex(rows:readonly unknown[],account:string,limit:number){
 if(rows.length>=limit)return null;
 const ids=new Set<string>();
 for(const value of rows){
  if(!value||typeof value!=="object")return null;
  const r=value as {id?:unknown;user_id?:unknown;updated_at?:unknown};
  if(typeof r.id!=="string"||!r.id||ids.has(r.id)||r.user_id!==account||!(r.updated_at===null||typeof r.updated_at==="string"&&Number.isFinite(Date.parse(r.updated_at))))return null;
  ids.add(r.id);
 }
 return ids;
}
