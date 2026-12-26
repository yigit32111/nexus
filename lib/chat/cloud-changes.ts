import type {SupabaseClient} from "@supabase/supabase-js";
import {CHAT_CLOUD_FIELDS,type CloudChat} from "./cloud-history.ts";
import {validCompleteChatIndex} from "./history-deletion.ts";
const INDEX_FIELDS="id,user_id,updated_at";
const BATCH_SIZE=50;
const INDEX_PAGE_SIZE=1000;
const stamp=(v:unknown)=>v===null?0:typeof v==="string"&&v?Date.parse(v):NaN;
type LocalVersion={id:string;updatedAt:number;cloudVersion?:string|null};

/** Refresh an index first, then fetch missing rows without downloading unchanged messages. */
export async function readCloudChatChanges(client:SupabaseClient,accountId:string,local:readonly LocalVersion[],signal:AbortSignal,onCompleteIndex?:(ids:ReadonlySet<string>)=>void,deferred=false):Promise<CloudChat[]|null>{
 if(!accountId||signal.aborted)return null;
 try{
  const versions=new Map(local.map(chat=>[chat.id,chat]));
  // A stable primary-key cursor keeps edits to updated_at from shifting page boundaries.
  // Never infer a deletion from an incomplete, inconsistent or cancelled index.
  const index:Pick<CloudChat,"id"|"user_id"|"updated_at">[]=[];
  let cursor:string|undefined;
  let expected:number|undefined;
  while(!signal.aborted){
   const table=client.from("nexus_chats");
   const select=onCompleteIndex?table.select(INDEX_FIELDS,{count:"exact"}):table.select(INDEX_FIELDS);
   let query=select.eq("user_id",accountId).order("id",{ascending:true}).limit(INDEX_PAGE_SIZE).abortSignal(signal);
   if(cursor!==undefined)query=query.gt("id",cursor);
   const {data,error,count}=await query;
   if(error||!Array.isArray(data)||signal.aborted||data.length>INDEX_PAGE_SIZE)return null;
   if(!index.length&&typeof count==="number"&&Number.isSafeInteger(count)&&count>=0)expected=count;
   // PostgREST counts only rows matching the current cursor filter.
   if(expected!==undefined&&count!==expected-index.length)return null;
   if(cursor!==undefined||expected!==undefined&&expected>data.length){
    if(!data.length)return null;
    for(const row of data){
     if(!row||row.user_id!==accountId||typeof row.id!=="string"||!row.id||
        (cursor!==undefined&&row.id<=cursor)||!Number.isFinite(stamp(row.updated_at)))return null;
     cursor=row.id;
    }
   }
   index.push(...data);
   if(expected===undefined||index.length===expected)break;
   if(index.length>expected)return null;
  }
  if(signal.aborted)return null;
  const completeIds=onCompleteIndex&&expected!==undefined?validCompleteChatIndex(index,accountId,expected):null;
  const finish=(rows:CloudChat[])=>{if(completeIds&&!signal.aborted)onCompleteIndex?.(completeIds);return rows;};
  const ids=new Set<string>();
  for(const row of index){
   if(!row||row.user_id!==accountId||typeof row.id!=="string"||!row.id)continue;
   const time=stamp(row.updated_at);
   if(!Number.isFinite(time))continue;
   const previous=versions.get(row.id);
   if(!previous||!Number.isFinite(previous.updatedAt)||time>previous.updatedAt||(deferred&&previous.cloudVersion!==row.updated_at))ids.add(row.id);
  }
  if(!ids.size)return finish([]);
  // Avoid many payload requests during large change bursts: retain the previous full-refresh strategy.
  if(!deferred&&ids.size>BATCH_SIZE*2&&index.length<=INDEX_PAGE_SIZE){
   const full=await client.from("nexus_chats").select(CHAT_CLOUD_FIELDS).eq("user_id",accountId)
    .order("updated_at",{ascending:false}).limit(INDEX_PAGE_SIZE).abortSignal(signal);
   if(full.error||!Array.isArray(full.data)||signal.aborted||full.data.length>INDEX_PAGE_SIZE)return null;
   return finish(full.data.filter(row=>row&&row.user_id===accountId&&typeof row.id==="string"&&row.id&&Number.isFinite(stamp(row.updated_at))));
  }
  const pending=[...ids],rows:CloudChat[]=[];
  for(let i=0;i<pending.length;i+=BATCH_SIZE){
   if(signal.aborted)return null;
   const batch=pending.slice(i,i+BATCH_SIZE);
   const allowed=new Set(batch);
   const result=await client.from("nexus_chats").select(CHAT_CLOUD_FIELDS).eq("user_id",accountId)
    .in("id",batch).limit(BATCH_SIZE).abortSignal(signal);
   if(result.error||!Array.isArray(result.data)||signal.aborted||result.data.length>BATCH_SIZE)return null;
   for(const row of result.data){
    if(!row||row.user_id!==accountId||!allowed.has(row.id)||!Number.isFinite(stamp(row.updated_at)))continue;
    allowed.delete(row.id);rows.push(row);
   }
   if(deferred&&allowed.size)return null;
  }
  return finish(rows);
 }catch{return null;}
}
