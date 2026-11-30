import "server-only";
import {createAdminClient} from "../../utils/supabase/admin";
import {isCoreOwnerId} from "./permissions";
import {developerAccessStatus} from "./developer-access-store";
import {configured} from "../billing/server";
import {sharedEmbeddingRateGate} from "./embedding-rate-limit";
export async function developerAdminStatus(owner:string){
 if(!isCoreOwnerId(owner)||!(await developerAccessStatus(owner))?.enabled)return null;
 const db=createAdminClient();
 const [limits,logs]=await Promise.all([
  db.from("nexus_core_limits").select("global_requests,user_requests,paid_enabled").eq("id",true).single(),
  db.from("nexus_usage_logs").select("id",{count:"exact",head:true}).gte("created_at",new Date().toISOString().slice(0,10)+"T00:00:00Z")
 ]);
 if(limits.error||logs.error||!limits.data||logs.count===null)throw Error("status_unavailable");
 const safe=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0?v:null;
 // Recheck the grant after I/O. No user identifiers, credentials, raw logs or financial records.
 if(!(await developerAccessStatus(owner))?.enabled)return null;
 return {role:"developer_admin_diagnostics",globalDailyRequestLimit:safe(limits.data.global_requests),userDailyRequestLimit:safe(limits.data.user_requests),usageRecordsToday:safe(logs.count),paidModelAccessEnabled:limits.data.paid_enabled===true,billingConfigured:configured(),embeddingConfigured:process.env.NEXUS_SEMANTIC_EMBEDDINGS==="true"&&!!process.env.NEXUS_EMBEDDING_KEY,embeddingCooldown:sharedEmbeddingRateGate.current(),sensitiveExecutionAvailable:false};
}
