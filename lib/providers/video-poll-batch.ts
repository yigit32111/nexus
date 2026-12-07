import {videoAssetId} from "./video-assets.ts";
import {runVideoPollTick,type VideoPollOps} from "./video-poll-worker.ts";
type Candidate={user_id:string;request_id:string};
export function parseVideoPollCandidates(raw:unknown,limit:number):Candidate[]|null{
 if(!Number.isSafeInteger(limit)||limit<1||limit>10||!Array.isArray(raw)||raw.length>limit)return null;
 const result:Candidate[]=[],seen=new Set<string>();
 for(const row of raw){
  if(!row||typeof row!=="object"||typeof row.user_id!=="string"||typeof row.request_id!=="string"||videoAssetId(row.user_id)!==row.user_id||videoAssetId(row.request_id)!==row.request_id)return null;
  const key=row.user_id+":"+row.request_id;
  if(seen.has(key))return null;
  seen.add(key);result.push({user_id:row.user_id,request_id:row.request_id});
 }
 return result;
}
type Summary={status:"disabled"|"unavailable"|"complete"|"interrupted";selected:number;processed:number;outcomes:Record<string,number>};
type BatchOps=VideoPollOps&{list:(limit:number,signal:AbortSignal)=>Promise<unknown>};
/** Internal only. No timer, public route, provider submission or default enablement. */
export async function runVideoPollBatch(enabled:boolean,ops:BatchOps,signal:AbortSignal,limit=2):Promise<Summary>{
 const summary:Summary={status:"disabled",selected:0,processed:0,outcomes:{}};
 if(!enabled)return summary;
 if(!Number.isSafeInteger(limit)||limit<1||limit>2||signal.aborted){summary.status="unavailable";return summary;}
 const controller=new AbortController();
 let stop:()=>void=()=>{};
 const timeout=new Promise<null>(resolve=>{stop=()=>{controller.abort();resolve(null);};});
 const timer=setTimeout(stop,4500);
 signal.addEventListener("abort",stop,{once:true});
 let candidates:Candidate[]|null=null;
 try{
  if(!signal.aborted){
   const rows=await Promise.race([Promise.resolve().then(()=>controller.signal.aborted?null:ops.list(limit,controller.signal)),timeout]);
   if(!controller.signal.aborted)candidates=parseVideoPollCandidates(rows,limit);
  }
 }catch{/* unavailable */}
 finally{clearTimeout(timer);signal.removeEventListener("abort",stop);}
 if(!candidates||signal.aborted){summary.status="unavailable";return summary;}
 summary.selected=candidates.length;summary.status="complete";
 // Sequential execution bounds active media buffers. No retry within this batch.
 for(const row of candidates){
  if(signal.aborted){summary.status="interrupted";break;}
  const result=await runVideoPollTick(row.user_id,row.request_id,ops,signal);
  summary.processed++;
  summary.outcomes[result.status]=(summary.outcomes[result.status]??0)+1;
  if(result.status==="unresolved"||result.status==="unavailable"||result.status==="archive_unresolved"||signal.aborted){summary.status="interrupted";break;}
 }
 return summary;
}
