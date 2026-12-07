import {type VideoModel} from "./video-catalog.ts";
import {screenVideoRequest,type VideoModerator} from "./video-safety.ts";
import {videoReservation,type VerifiedVideoQuote} from "./video-credit-policy.ts";
import {videoRequestHash,ledgerState} from "./video-job-ledger.ts";
import {createVideoJob,type VideoJobTransport} from "./video-job-flow.ts";
type QuoteRequest=VerifiedVideoQuote["request"];
type Limits=Parameters<typeof videoReservation>[3];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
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
 ops:VideoSubmitOps;signal:AbortSignal;now?:()=>number
}):Promise<VideoSubmitResult>{
 const {enabled,owner,requestId,maxAuthorizedMicrousd,input,models,moderator,transport,ops,signal}=options;
 const now=options.now??Date.now;
 if(!enabled||!transport||!moderator)return {status:"disabled"};
 if(!uuid.test(owner)||!uuid.test(requestId)||!Number.isSafeInteger(maxAuthorizedMicrousd)||maxAuthorizedMicrousd<1||maxAuthorizedMicrousd>5000000)return {status:"invalid"};
 if(signal.aborted)return {status:"unavailable"};
 const screened=await screenVideoRequest(input,models,moderator,signal);
 if(screened.status!=="allowed")return {status:screened.status};
 let price:Awaited<ReturnType<VideoSubmitOps["quote"]>>;
 try{price=await ops.quote(owner,screened.request,signal);}catch{return {status:"unavailable"};}
 if(!price||signal.aborted)return {status:"unavailable"};
 const reservation=videoReservation(screened.request,models,price.quote,{...price.limits,perRequest:Math.min(price.limits.perRequest,maxAuthorizedMicrousd)},now());
 if(!reservation)return {status:"not_authorized"};
 const request=Object.freeze({...reservation.request});
 const expiresAt=price.quote.expiresAt;
 try{
  // The atomic RPC reserves credits AND claims the job; never call the separate claim RPC.
  if(!await ops.reserve(owner,requestId,videoRequestHash(request),request.model,reservation.reservedMicrousd))return {status:"not_authorized"};
 }catch{return {status:"unresolved"};}
 const unknown=async()=>{try{await ops.unknown(owner,requestId);}catch{/* hold remains */}return {status:"unresolved"} as const;};
 if(signal.aborted||now()>=expiresAt)return unknown();
 try{
  const job=await createVideoJob(request,models,transport,signal);
  const state=ledgerState(job);
  if(!await ops.record(owner,requestId,job.id,state))return unknown();
  return {status:"accepted",requestId,state};
 }catch{return unknown();}
}
