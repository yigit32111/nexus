import {createHash} from "node:crypto";
import type {StageMs} from "./response-metrics.ts";
type Entry={expires:number;reply:string;bytes:number};
const boundedInt=(value:number,fallback:number,min:number,max:number)=>Number.isFinite(value)?Math.max(min,Math.min(max,Math.floor(value))):fallback;
export class PrivateResponseCache{
 private entries=new Map<string,Entry>();
 private ttl:number;
 private capacity:number;
 private maxBytes:number;
 private usedBytes=0;
 // Conservative lower bound: removal may leave it stale, but never later than a live expiry.
 private nextExpiry=Infinity;
 constructor(ttl=120000,capacity=100,maxBytes=512*1024){
  this.ttl=boundedInt(ttl,120000,1,120000);
  this.capacity=boundedInt(capacity,100,1,1000);
  this.maxBytes=boundedInt(maxBytes,512*1024,1,4*1024*1024);
 }
 key(account:string,payload:string){return createHash("sha256").update(JSON.stringify([account,payload])).digest("hex");}
 private remove(key:string){
  const entry=this.entries.get(key);
  if(entry){this.usedBytes-=entry.bytes;this.entries.delete(key);}
 }
 get(key:string,now=Date.now()){
  if(!Number.isFinite(now))return undefined;
  const entry=this.entries.get(key);
  if(!entry||entry.expires<=now){this.remove(key);return undefined;}
  // Promote recently used entries without extending their absolute expiration.
  this.entries.delete(key);this.entries.set(key,entry);
  return entry.reply;
 }
 put(key:string,reply:string,now=Date.now()){
  if(!Number.isFinite(now)||!key||key.length>256||!reply.trim()||reply.length>12000)return;
  // Budget UTF-8 payload bytes; JS object/Map overhead is separately bounded by entry count.
  const bytes=Buffer.byteLength(key,"utf8")+Buffer.byteLength(reply,"utf8");
  if(bytes>this.maxBytes)return;
  if(now>=this.nextExpiry){
   this.nextExpiry=Infinity;
   for(const [k,v] of this.entries){
    if(v.expires<=now)this.remove(k);
    else this.nextExpiry=Math.min(this.nextExpiry,v.expires);
   }
  }
  this.remove(key);
  while(this.entries.size>=this.capacity||this.usedBytes+bytes>this.maxBytes){
   const oldest=this.entries.keys().next().value;
   if(oldest===undefined)break;
   this.remove(oldest);
  }
  const expires=now+this.ttl;
  this.entries.set(key,{expires,reply,bytes});
  this.nextExpiry=Math.min(this.nextExpiry,expires);
  this.usedBytes+=bytes;
 }
}
export const privateResponseCache=new PrivateResponseCache();
export const privatePlannerCache=new PrivateResponseCache(120000,200);
export function responseCacheEligible(options:{optIn:boolean;paid:boolean;research:boolean;attachments:boolean;project:boolean;gem:boolean;live:boolean;comparison:boolean;memoryOff:boolean;singleQuestion:boolean;customPrompt:boolean}){
 return options.optIn&&!options.paid&&!options.research&&!options.attachments&&!options.project&&!options.gem&&!options.live&&!options.comparison&&options.memoryOff&&options.singleQuestion&&!options.customPrompt;
}
export function cachedChatResponse(reply:string,model:string,stream:boolean,latencyMs:number,planner?:{plannerMode?:"model"|"fallback"|"skipped"|"cached";plannerMs?:number;plannerModel?:string;stageMs?:StageMs}){
 const usage={...planner,model,promptTokens:0,completionTokens:0,estimated:false,costMicrousd:0,cacheHit:true,latencyMs};
 const headers={"Cache-Control":"no-store"};
 if(!stream)return Response.json({reply,model,usage},{headers});
 return new Response("data: "+JSON.stringify({type:"content",text:reply})+"\n\ndata: "+JSON.stringify({type:"usage",usage})+"\n\ndata: [DONE]\n\n",{headers:{...headers,"Content-Type":"text/event-stream; charset=utf-8"}});
}

type OptionalResponseCache={
 get():Promise<string|undefined>;
 put(reply:string):Promise<boolean>;
};
/** Initialize request-scoped optional storage only on a local miss or an
 * eligible write. A local hit must not derive remote encryption keys,
 * normalize remote configuration, or evaluate the narrower shared policy.
 * Do not promote remote hits into a fresh local TTL or share request signals. */
export function lazyResponseCache(create:()=>OptionalResponseCache|undefined):OptionalResponseCache{
 let initialized=false;
 let cache:OptionalResponseCache|undefined;
 function resolve(){
  if(!initialized){
   initialized=true;
   cache=create();
  }
  return cache;
 }
 return {
  async get(){return resolve()?.get();},
  async put(reply){return await resolve()?.put(reply)??false;},
 };
}
