import "server-only";
import {weightedHealthPenalty} from "./health-weight";
import {createAdminClient} from "../../utils/supabase/admin";
import {modelHealth} from "./model-health";
type Row={model_id:string;latency_ms:number;failure_rate:number;samples:number;updated_at:string};
let snapshot=new Map<string,Row>(),loaded=0;
let loading:Promise<void>|undefined;
export async function refreshPersistentHealth(){
 if(Date.now()-loaded<60000)return;
 if(!loading)loading=(async()=>{
  try{
   const {data,error}=await createAdminClient().from("nexus_model_health").select("model_id,latency_ms,failure_rate,samples,updated_at").gte("updated_at",new Date(Date.now()-86400000).toISOString()).order("updated_at",{ascending:false}).limit(200).abortSignal(AbortSignal.timeout(1800));
   if(!error&&Array.isArray(data))snapshot=new Map(data.map(r=>[r.model_id,r as Row]));
  }catch{/* local observations still work */}
  finally{loaded=Date.now();}
 })().finally(()=>{loading=undefined;});
 await loading;
}
export function persistentHealthScore(id:string){
 const r=snapshot.get(id);
 if(!r||r.samples<3||!Number.isFinite(r.latency_ms)||!Number.isFinite(r.failure_rate)||Date.now()-Date.parse(r.updated_at)>86400000)return 0;
 return weightedHealthPenalty({samples:r.samples,failure:r.failure_rate,latency:r.latency_ms,ageMs:Date.now()-Date.parse(r.updated_at),maxAgeMs:86400000,failureWeight:3,failureCap:2,latencyScale:30000,latencyCap:1});
}
export async function observeModelHealth(id:string,success:boolean,ms:number){
 modelHealth.observe(id,success,ms);
 if(!Number.isFinite(ms)||ms<0)return;
 try{
  const {error}=await createAdminClient().rpc("nexus_record_model_health",{p_model:id,p_success:success,p_latency:Math.min(120000,Math.round(ms))}).abortSignal(AbortSignal.timeout(1800));
  if(error)console.error("NEXUS MODEL TELEMETRY",error.code);
 }catch{/* telemetry never blocks a response indefinitely */}
}
