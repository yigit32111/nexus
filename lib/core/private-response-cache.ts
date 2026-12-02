import {createHash} from "node:crypto";
import type {StageMs} from "./response-metrics.ts";
type Entry={expires:number;reply:string};
export class PrivateResponseCache{
 private entries=new Map<string,Entry>();
 private ttl:number;
 private capacity:number;
 constructor(ttl=120000,capacity=100){this.ttl=ttl;this.capacity=Math.max(1,Math.min(1000,Math.floor(capacity)||1));}
 key(account:string,payload:string){return createHash("sha256").update(JSON.stringify([account,payload])).digest("hex");}
 get(key:string,now=Date.now()){
  const entry=this.entries.get(key);
  if(!entry||entry.expires<=now){this.entries.delete(key);return undefined;}
  // Promote recently used entries without extending their absolute expiration.
  this.entries.delete(key);this.entries.set(key,entry);
  return entry.reply;
 }
 put(key:string,reply:string,now=Date.now()){
  if(!reply.trim()||reply.length>12000)return;
  for(const [k,v] of this.entries)if(v.expires<=now)this.entries.delete(k);
  this.entries.delete(key);
  while(this.entries.size>=this.capacity){const k=this.entries.keys().next().value;if(k===undefined)break;this.entries.delete(k);}
  this.entries.set(key,{expires:now+this.ttl,reply});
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
