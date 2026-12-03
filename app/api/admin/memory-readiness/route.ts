import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {createAdminClient} from "../../../../utils/supabase/admin";
import {FixedWindowRateGate} from "../../../../lib/core/fixed-window-rate-gate";
import {runMemoryReadiness} from "../../../../lib/workspace/memory-readiness";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const rate=new FixedWindowRateGate(6,60000,10);
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}});
export async function GET(req:Request){
 const user=await getCoreAdmin().catch(()=>null);
 if(!user||!isCoreOwnerId(user.id))return reply({error:"unauthorized"},401);
 if(!rate.allow(user.id))return reply({error:"rate_limited"},429);
 try{
  const db=createAdminClient();
  const result=await runMemoryReadiness({
   emptyRead:async()=>{
    const {data,error}=await db.from("nexus_memory_snapshots").select("revision").limit(0)
     .abortSignal(AbortSignal.any([req.signal,AbortSignal.timeout(5000)]));
    return !error&&Array.isArray(data)&&data.length===0;
   },
   invalidWriteRejected:async()=>{
    // The installed RPC rejects NULL account and negative revision before any DML.
    const {data,error}=await db.rpc("nexus_memory_snapshot_write",{p_user:null,p_expected:-1,p_records:[]})
     .abortSignal(AbortSignal.any([req.signal,AbortSignal.timeout(5000)]));
    return !error&&data===null;
   }
  });
  return reply({...result,enabled:process.env.NEXUS_DURABLE_MEMORY_ENABLED==="true"});
 }catch{return reply({error:"readiness_unavailable"},503);}
}
