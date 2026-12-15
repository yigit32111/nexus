import type {SupabaseClient} from "@supabase/supabase-js";
import {CHAT_CLOUD_FIELDS,type CloudChat} from "./cloud-history.ts";
import {validCompleteChatIndex} from "./history-deletion.ts";
const INDEX_FIELDS="id,user_id,updated_at";
const BATCH_SIZE=50;
const MAX_INDEX_ROWS=1000;
const stamp=(v:unknown)=>v===null?0:typeof v==="string"&&v?Date.parse(v):NaN;
type LocalVersion={id:string;updatedAt:number};

/** Ordinary background refresh only; initial/recovery history still uses full pagination. */
export async function readCloudChatChanges(client:SupabaseClient,accountId:string,local:readonly LocalVersion[],signal:AbortSignal,onCompleteIndex?:(ids:ReadonlySet<string>)=>void):Promise<CloudChat[]|null>{
 if(!accountId||signal.aborted)return null;
 try{
  const versions=new Map(local.map(chat=>[chat.id,chat.updatedAt]));
  const table=client.from("nexus_chats");
  const indexQuery=onCompleteIndex?table.select(INDEX_FIELDS,{count:"exact"}):table.select(INDEX_FIELDS);
  const index=await indexQuery.eq("user_id",accountId)
   .order("updated_at",{ascending:false}).limit(MAX_INDEX_ROWS).abortSignal(signal);
  if(index.error||!Array.isArray(index.data)||signal.aborted||index.data.length>MAX_INDEX_ROWS)return null;
  const completeIds=onCompleteIndex&&index.count===index.data.length?validCompleteChatIndex(index.data,accountId,MAX_INDEX_ROWS):null;
  const finish=(rows:CloudChat[])=>{if(completeIds&&!signal.aborted)onCompleteIndex?.(completeIds);return rows;};
  const ids=new Set<string>();
  for(const row of index.data){
   if(!row||row.user_id!==accountId||typeof row.id!=="string"||!row.id)continue;
   const time=stamp(row.updated_at);
   if(!Number.isFinite(time))continue;
   const previous=versions.get(row.id);
   if(previous===undefined||!Number.isFinite(previous)||time>previous)ids.add(row.id);
  }
  if(!ids.size)return finish([]);
  // Avoid many payload requests during large change bursts: retain the previous full-refresh strategy.
  if(ids.size>BATCH_SIZE*2){
   const full=await client.from("nexus_chats").select(CHAT_CLOUD_FIELDS).eq("user_id",accountId)
    .order("updated_at",{ascending:false}).limit(MAX_INDEX_ROWS).abortSignal(signal);
   if(full.error||!Array.isArray(full.data)||signal.aborted||full.data.length>MAX_INDEX_ROWS)return null;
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
  }
  return finish(rows);
 }catch{return null;}
}
