import {videoAssetId} from "./video-assets.ts";
type Outcome="pending"|"cost_pending"|"saved"|"failed"|"blocked"|"cost_review"|"archive_unresolved"|"unavailable"|"missing";
const valid=new Set<Outcome>(["pending","cost_pending","saved","failed","blocked","cost_review","archive_unresolved","unavailable","missing"]);
export type VideoPollOps={
 claim:(owner:string,id:string)=>Promise<string|null>;
 run:(owner:string,id:string,signal:AbortSignal)=>Promise<{status:Outcome}>;
 finish:(owner:string,id:string,token:string,outcome:Outcome)=>Promise<boolean>;
};
/** One bounded, account-scoped tick. No automatic scheduler or paid submission. */
export async function runVideoPollTick(owner:string,id:string,ops:VideoPollOps,signal:AbortSignal){
 if(videoAssetId(owner)!==owner||videoAssetId(id)!==id||signal.aborted)return {status:"skipped"} as const;
 let token:string|null;
 try{token=await ops.claim(owner,id);}catch{return {status:"unresolved"} as const;}
 if(!token)return {status:"skipped"} as const;
 if(videoAssetId(token)!==token)return {status:"unresolved"} as const;
 // A noncooperative operation must never release a lease for automatic retry.
 const deadline=AbortSignal.any([signal,AbortSignal.timeout(90000)]);
 let outcome:Outcome="unavailable";
 try{
  if(!deadline.aborted){
   const result=await ops.run(owner,id,deadline);
   if(!deadline.aborted&&valid.has(result.status))outcome=result.status;
  }
 }catch{/* stop ambiguous work */}
 try{
  if(!await ops.finish(owner,id,token,outcome))return {status:"unresolved"} as const;
  return {status:outcome};
 }catch{return {status:"unresolved"} as const;}
}
