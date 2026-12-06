import {createHash} from "node:crypto";
import {buildVideoRequest,parseVideoJob,type VideoModel} from "./video-catalog.ts";
type Request=NonNullable<ReturnType<typeof buildVideoRequest>>;
type ProviderJob=NonNullable<ReturnType<typeof parseVideoJob>>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function videoRequestHash(request:Request){
 // Fixed field order; no plaintext prompt needs to be stored by the ledger.
 return createHash("sha256").update(JSON.stringify([request.model,request.prompt,request.duration,request.aspect_ratio,request.resolution,request.generate_audio])).digest("hex");
}
export function ledgerState(job:ProviderJob){
 return ["completed","failed","cancelled","expired"].includes(job.status)?job.status:"active";
}
export type VideoLedgerOps={
 claim:(owner:string,id:string,hash:string)=>Promise<boolean>;
 record:(owner:string,id:string,providerId:string,state:string)=>Promise<boolean>;
 unknown:(owner:string,id:string)=>Promise<unknown>;
};
/** Isolated orchestration contract. dispatch must be a trusted, separately billed
 * and moderated operation. This helper itself never authorizes spending. */
export async function submitTrackedVideo(owner:string,id:string,input:unknown,models:readonly VideoModel[],ops:VideoLedgerOps,dispatch:(request:Request)=>Promise<unknown>){
 const request=buildVideoRequest(input,models);
 if(!request||!uuid.test(owner)||!uuid.test(id))return {status:"invalid"} as const;
 try{
  if(!await ops.claim(owner,id,videoRequestHash(request)))return {status:"duplicate"} as const;
 }catch{return {status:"unresolved"} as const;}
 const markUnknown=async()=>{try{await ops.unknown(owner,id);}catch{/* retain claim */}};
 try{
  const job=parseVideoJob(await dispatch(request));
  if(!job){await markUnknown();return {status:"unresolved"} as const;}
  if(!await ops.record(owner,id,job.id,ledgerState(job))){await markUnknown();return {status:"unresolved"} as const;}
  return {status:"recorded",providerJob:job} as const;
 }catch{await markUnknown();return {status:"unresolved"} as const;}
}
