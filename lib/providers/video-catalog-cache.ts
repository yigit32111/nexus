import type {VideoModel} from "./video-catalog.ts";
/** Bounded process-local metadata cache. No prompts, user data, or video jobs. */
export function createVideoCatalogCache(now=Date.now,ttlMs=60000){
 let scope="",epoch=0,expires=0,rows:VideoModel[]|null=null,inflight:Promise<VideoModel[]>|null=null;
 return {get(key:string,load:()=>Promise<VideoModel[]>):Promise<VideoModel[]>{
  if(key!==scope){scope=key;epoch++;rows=null;expires=0;inflight=null;}
  if(rows&&now()<expires)return Promise.resolve(rows);
  if(inflight)return inflight;
  // Expired metadata is not a fallback after provider failure.
  rows=null;
  const current=epoch;
  const pending=Promise.resolve().then(load).then(result=>{
   if(epoch===current){rows=result;expires=now()+ttlMs;}
   return result;
  }).finally(()=>{if(epoch===current&&inflight===pending)inflight=null;});
  inflight=pending;
  return pending;
 }};
}
