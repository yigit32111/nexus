import "server-only";
import {after} from "next/server";
import {persistedHealthPenalty} from "./health-weight";
import {createAdminClient} from "../../utils/supabase/admin";
import {modelHealth} from "./model-health";
import {autoHealth} from "./auto-health-store";
import {sharedHealthSnapshot,sanitizeHealthRows} from "./shared-model-health";
type Row={model_id:string;latency_ms:number;failure_rate:number;samples:number;updated_at:string};
let snapshot=new Map<string,Row>(),loaded=0;
let loading:Promise<void>|undefined;
export async function refreshPersistentHealth(){
 if(Date.now()-loaded<60000)return;
 if(!loading)loading=(async()=>{
  let snapshotTime:number|undefined;
  try{
   const shared=sharedHealthSnapshot(process.env);
   const cached=await shared?.get();
   if(cached){snapshot=new Map(cached.rows.map(r=>[r.model_id,r]));snapshotTime=cached.created;return;}
   const {data,error}=await createAdminClient().from("nexus_model_health").select("model_id,latency_ms,failure_rate,samples,updated_at").gte("updated_at",new Date(Date.now()-86400000).toISOString()).order("updated_at",{ascending:false}).limit(200).abortSignal(AbortSignal.timeout(1800));
   if(!error&&Array.isArray(data)){
    const rows=sanitizeHealthRows(data);
    if(rows){snapshot=new Map(rows.map(r=>[r.model_id,r]));await shared?.put(rows);}
   }
  }catch{/* local observations still work */}
  finally{loaded=snapshotTime??Date.now();}
 })().finally(()=>{loading=undefined;});
 await loading;
}
export function persistentHealthScore(id:string,now=Date.now()){
 return persistedHealthPenalty(snapshot.get(id),now);
}
export async function observeModelHealth(id:string,success:boolean,ms:number){
 const delay=modelHealth.observe(id,success,ms);
 if(!Number.isFinite(ms)||ms<0)return;
 // Publish cooldowns immediately, including the synchronous in-process hold.
 // Only the advisory history write may finish after the response.
 const write=recordLatency(id,success,ms);
 try{after(write);}catch{ /* Outside Next request scope the bounded write still runs. */ }
 if(delay)await autoHealth.hold("model:"+id,delay,"failure");
}
async function recordLatency(id:string,success:boolean,ms:number){
 try{
  const {error}=await createAdminClient().rpc("nexus_record_model_health",{p_model:id,p_success:success,p_latency:Math.min(120000,Math.round(ms))}).abortSignal(AbortSignal.timeout(1800));
  if(error)console.error("NEXUS MODEL TELEMETRY",error.code);
 }catch{/* telemetry never blocks a response indefinitely */}

}
