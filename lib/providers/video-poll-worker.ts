import {videoAssetId} from "./video-assets.ts";
type Outcome="pending"|"cost_pending"|"saved"|"failed"|"blocked"|"cost_review"|"archive_unresolved"|"unavailable"|"missing";
const valid=new Set<Outcome>(["pending","cost_pending","saved","failed","blocked","cost_review","archive_unresolved","unavailable","missing"]);
export type VideoPollOps={
 claim:(owner:string,id:string)=>Promise<string|null>;
 run:(owner:string,id:string,signal:AbortSignal)=>Promise<{status:Outcome}>;
 finish:(owner:string,id:string,token:string,outcome:Outcome)=>Promise<boolean>;
};
const expired=Symbol("video_deadline");
/** A late result cannot authorize a retry. Cancellation is cooperative for underlying I/O. */
async function bounded<T>(work:(signal:AbortSignal)=>Promise<T>,ms:number,parent?:AbortSignal):Promise<T|typeof expired>{
 if(parent?.aborted)return expired;
 const c=new AbortController();
 let stop:()=>void=()=>{};
 const deadline=new Promise<typeof expired>(resolve=>{stop=()=>{c.abort();resolve(expired);};});
 const timer=setTimeout(stop,ms);
 parent?.addEventListener("abort",stop,{once:true});
 try{
  if(parent?.aborted){stop();return expired;}
  const result=await Promise.race([Promise.resolve().then<T|typeof expired>(()=>c.signal.aborted?expired:work(c.signal)),deadline]);
  return c.signal.aborted?expired:result;
 }finally{clearTimeout(timer);parent?.removeEventListener("abort",stop);}
}
/** One bounded, account-scoped tick. No scheduler or paid submission. */
export async function runVideoPollTick(owner:string,id:string,ops:VideoPollOps,signal:AbortSignal,limits:{leaseMs?:number;workMs?:number}={}){
 const leaseMs=limits.leaseMs??5000,workMs=limits.workMs??90000;
 if(!Number.isSafeInteger(leaseMs)||leaseMs<1||leaseMs>5000||!Number.isSafeInteger(workMs)||workMs<1||workMs>90000)throw Error("VIDEO_POLL_DEADLINE");
 if(videoAssetId(owner)!==owner||videoAssetId(id)!==id||signal.aborted)return {status:"skipped"} as const;
 let token:string|null|typeof expired;
 try{token=await bounded(()=>ops.claim(owner,id),leaseMs,signal);}catch{return {status:"unresolved"} as const;}
 // Claim may have happened even if the reply was lost. Never claim twice here.
 if(token===expired)return {status:"unresolved"} as const;
 if(!token)return {status:"skipped"} as const;
 if(videoAssetId(token)!==token)return {status:"unresolved"} as const;
 let outcome:Outcome="unavailable";
 try{
  const result=await bounded(s=>ops.run(owner,id,s),workMs,signal);
  if(result!==expired&&!signal.aborted&&valid.has(result.status))outcome=result.status;
 }catch{/* stop ambiguous work */}
 // Even after parent cancellation, try to stop the exact owned lease.
 // "unavailable" stops the job; late work can never authorize automatic retry.
 try{
  if(await bounded(()=>ops.finish(owner,id,token as string,outcome),leaseMs)!==true)return {status:"unresolved"} as const;
  return {status:outcome};
 }catch{return {status:"unresolved"} as const;}
}
