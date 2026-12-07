import {type VideoModel} from "./video-catalog.ts";
import {screenVideoRequest,type VideoModerator} from "./video-safety.ts";
import {videoReservation,type VerifiedVideoQuote} from "./video-credit-policy.ts";
import {videoRequestHash,ledgerState} from "./video-job-ledger.ts";
import {createVideoJob,type VideoJobTransport} from "./video-job-flow.ts";
type QuoteRequest=VerifiedVideoQuote["request"];
type Limits=Parameters<typeof videoReservation>[3];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const expired=Symbol("video_submit_deadline");
async function bounded<T>(work:(signal:AbortSignal)=>Promise<T>,ms:number,parent?:AbortSignal):Promise<T|typeof expired>{
 if(parent?.aborted)return expired;
 const c=new AbortController();let stop=()=>{};
 const deadline=new Promise<typeof expired>(resolve=>{stop=()=>{c.abort();resolve(expired);};});
 const timer=setTimeout(stop,ms);parent?.addEventListener("abort",stop,{once:true});
 try{
  if(parent?.aborted){stop();return expired;}
  const result=await Promise.race([Promise.resolve().then<T|typeof expired>(()=>c.signal.aborted?expired:work(c.signal)),deadline]);
  return c.signal.aborted?expired:result;
 }finally{clearTimeout(timer);parent?.removeEventListener("abort",stop);}
}
export type VideoSubmitOps={
 quote:(owner:string,request:Readonly<QuoteRequest>,signal:AbortSignal)=>Promise<{quote:VerifiedVideoQuote;limits:Limits}|null>;
 reserve:(owner:string,id:string,hash:string,model:string,amount:number)=>Promise<boolean>;
 record:(owner:string,id:string,providerId:string,state:string)=>Promise<boolean>;
 unknown:(owner:string,id:string)=>Promise<unknown>;
};
export type VideoSubmitResult={status:"disabled"|"invalid"|"blocked"|"unavailable"|"not_authorized"|"unresolved"}|{status:"accepted";requestId:string;state:string};
/** Internal only. Caller derives owner from verified authentication, validates consent and
 * supplies trusted moderation, price and transport adapters. No endpoint enables this yet. */
export async function submitVideoPipeline(options:{
 enabled:boolean;owner:string;requestId:string;maxAuthorizedMicrousd:number;input:unknown;
 models:readonly VideoModel[];moderator:VideoModerator|null;transport:VideoJobTransport|null;
 ops:VideoSubmitOps;signal:AbortSignal;now?:()=>number;deadlines?:{quoteMs?:number;ledgerMs?:number;dispatchMs?:number}
}):Promise<VideoSubmitResult>{
 const {enabled,owner,requestId,maxAuthorizedMicrousd,input,models,moderator,transport,ops,signal}=options;
 const now=options.now??Date.now;
 const quoteMs=options.deadlines?.quoteMs??5000,ledgerMs=options.deadlines?.ledgerMs??5000,dispatchMs=options.deadlines?.dispatchMs??15000;
 if(![[quoteMs,5000],[ledgerMs,5000],[dispatchMs,15000]].every(([v,max])=>Number.isSafeInteger(v)&&v>=1&&v<=max))return {status:"invalid"};
 if(!enabled||!transport||!moderator)return {status:"disabled"};
 if(!uuid.test(owner)||!uuid.test(requestId)||!Number.isSafeInteger(maxAuthorizedMicrousd)||maxAuthorizedMicrousd<1||maxAuthorizedMicrousd>5000000)return {status:"invalid"};
 if(signal.aborted)return {status:"unavailable"};
 const screened=await screenVideoRequest(input,models,moderator,signal);
 if(screened.status!=="allowed")return {status:screened.status};
 let price:Awaited<ReturnType<VideoSubmitOps["quote"]>>|typeof expired;
 try{price=await bounded(s=>ops.quote(owner,screened.request,s),quoteMs,signal);}catch{return {status:"unavailable"};}
 if(!price||price===expired||signal.aborted)return {status:"unavailable"};
 // Copy the validated values once; later provider-side mutation cannot extend expiry.
 const quote=price.quote&&{...price.quote,request:{...price.quote.request}};
 const limits={...price.limits};
 const reservation=videoReservation(screened.request,models,quote,{...limits,perRequest:Math.min(limits.perRequest,maxAuthorizedMicrousd)},now());
 if(!reservation)return {status:"not_authorized"};
 const request=Object.freeze({...reservation.request});
 const expiresAt=quote.expiresAt;
 try{
  const reserved=await bounded(()=>ops.reserve(owner,requestId,videoRequestHash(request),request.model,reservation.reservedMicrousd),ledgerMs,signal);
  // A lost reserve reply may conceal a committed hold. Never dispatch or claim again.
  if(reserved===expired)return {status:"unresolved"};
  if(reserved!==true)return {status:"not_authorized"};
 }catch{return {status:"unresolved"};}
 const unknown=async()=>{try{await bounded(()=>ops.unknown(owner,requestId),ledgerMs);}catch{/* hold remains */}return {status:"unresolved"} as const;};
 if(signal.aborted||now()>=expiresAt)return unknown();
 try{
  const remaining=Math.min(dispatchMs,expiresAt-now());
  if(!Number.isSafeInteger(remaining)||remaining<1)return unknown();
  const job=await bounded(s=>createVideoJob(request,models,transport,s),remaining,signal);
  if(job===expired)return unknown();
  const state=ledgerState(job);
  // Record known job identity even when the caller disconnects. Never send another POST.
  const recorded=await bounded(()=>ops.record(owner,requestId,job.id,state),ledgerMs);
  if(recorded!==true)return unknown();
  return signal.aborted?{status:"unresolved"}:{status:"accepted",requestId,state};
 }catch{return unknown();}
}
