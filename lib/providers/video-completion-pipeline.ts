import {parseVideoJob} from "./video-catalog.ts";
import {videoAssetId} from "./video-assets.ts";
import {videoSettlement} from "./video-credit-policy.ts";
import {ledgerState} from "./video-job-ledger.ts";
import {readCompletedVideo,refreshVideoJob,type VideoJobTransport} from "./video-job-flow.ts";
import {screenApprovedVideo,type VideoModerator} from "./video-safety.ts";
type StoredJob={owner:string;requestId:string;providerId:string;state:string;reservedMicrousd:number;archive?:{id:string;stored:boolean}};
type VerifiedCost={providerId:string;finalVerified:boolean;actualMicrousd:unknown};
export type VideoCompletionOps={
 load:(owner:string,requestId:string)=>Promise<StoredJob|null>;
 record:(owner:string,requestId:string,providerId:string,state:string)=>Promise<boolean>;
 cost:(providerId:string,signal:AbortSignal)=>Promise<VerifiedCost|null>;
 settle:(owner:string,requestId:string,providerId:string,actual:number)=>Promise<boolean>;
 claimArchive:(owner:string,requestId:string)=>Promise<string|null>;
 persist:(owner:string,assetId:string,bytes:Uint8Array)=>Promise<string>;
};
export type VideoCompletionResult={status:"missing"|"unavailable"|"pending"|"cost_pending"|"cost_review"|"failed"|"blocked"|"archive_unresolved"}|{status:"saved";assetId:string};
/** Internal-only completion flow; verified account and trusted cost/moderation adapters required. */
export async function completeVideoPipeline(owner:string,requestId:string,ops:VideoCompletionOps,transport:VideoJobTransport,moderator:VideoModerator|null,signal:AbortSignal):Promise<VideoCompletionResult>{
 if(videoAssetId(owner)!==owner||videoAssetId(requestId)!==requestId)return {status:"missing"};
 if(signal.aborted)return {status:"unavailable"};
 try{
  const row=await ops.load(owner,requestId);
  if(signal.aborted)return {status:"unavailable"};
  if(!row||row.owner!==owner||row.requestId!==requestId)return {status:"missing"};
  if(!["active","completed","failed","cancelled","expired"].includes(row.state))return {status:"pending"};
  const parsed=parseVideoJob({id:row.providerId,status:row.state==="active"?"pending":row.state});
  if(!parsed||!Number.isSafeInteger(row.reservedMicrousd)||row.reservedMicrousd<1||row.reservedMicrousd>5000000)return {status:"unavailable"};
  if(row.archive){
   if(row.state!=="completed"||videoAssetId(row.archive.id)!==row.archive.id)return {status:"unavailable"};
   return row.archive.stored===true?{status:"saved",assetId:row.archive.id}:{status:"archive_unresolved"};
  }
  const job=await refreshVideoJob(parsed,transport,signal);
  if(signal.aborted)return {status:"unavailable"};
  const state=ledgerState(job);
  if(row.state==="active"&&!await ops.record(owner,requestId,job.id,state))return {status:"unavailable"};
  if(signal.aborted)return {status:"unavailable"};
  if(state==="active")return {status:"pending"};
  // Terminal does not imply zero cost. Only independently verified final cost may settle.
  const evidence=await ops.cost(job.id,signal);
  if(signal.aborted)return {status:"unavailable"};
  if(!evidence||evidence.providerId!==job.id)return {status:"cost_pending"};
  const action=videoSettlement(row.reservedMicrousd,evidence.actualMicrousd,evidence.finalVerified===true);
  if(action.action==="retain")return {status:"cost_pending"};
  if(action.action==="review_overrun")return {status:"cost_review"};
  const settled=await ops.settle(owner,requestId,job.id,action.actualMicrousd);
  if(signal.aborted)return {status:"unavailable"};
  if(!settled)return {status:"cost_pending"};
  if(state!=="completed")return {status:"failed"};
  if(!moderator||signal.aborted)return {status:"unavailable"};
  const {bytes}=await readCompletedVideo(job,transport,signal);
  const screened=await screenApprovedVideo(bytes,moderator,signal);
  if(signal.aborted)return {status:"unavailable"};
  if(screened.status==="blocked")return {status:"blocked"};
  if(screened.status!=="allowed"||signal.aborted)return {status:"unavailable"};
  // Atomically claim exactly one archive asset per job after verification.
  // Ambiguous claims or writes remain for reconciliation; no overwrite or second save.
  const assetId=await ops.claimArchive(owner,requestId);
  if(!assetId||videoAssetId(assetId)!==assetId||signal.aborted)return {status:"archive_unresolved"};
  try{
   const stored=await ops.persist(owner,assetId,screened.bytes);
   return !signal.aborted&&stored==="stored"?{status:"saved",assetId}:{status:"archive_unresolved"};
  }
  catch{return {status:"archive_unresolved"};}
 }catch{return {status:"unavailable"};}
}
