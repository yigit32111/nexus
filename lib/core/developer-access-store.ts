import "server-only";
import {randomUUID} from "node:crypto";
import {createAdminClient} from "../../utils/supabase/admin";
import {isCoreOwnerId} from "./permissions";
import {developerGrantDurations,type DeveloperGrantMinutes} from "./developer-admin-policy";
const TABLE="nexus_developer_access_v1";
export async function developerAccessStatus(owner:string){
 if(!isCoreOwnerId(owner))return null;
 const {data,error}=await createAdminClient().from(TABLE).select("enabled_until,last_run_at,last_status,last_completed_at").eq("owner_id",owner).maybeSingle();
 if(error)throw Error("developer_access_unavailable");
 return {enabled:!!data&&Date.parse(data.enabled_until)>Date.now(),enabledUntil:data?.enabled_until??null,lastRunAt:data?.last_run_at??null,lastStatus:data?.last_status??null,lastCompletedAt:data?.last_completed_at??null};
}
export async function changeDeveloperAccess(owner:string,enabled:boolean,minutes:DeveloperGrantMinutes=15){
 if(!isCoreOwnerId(owner)||!developerGrantDurations.includes(minutes))return false;
 const {error}=await createAdminClient().from(TABLE).upsert({owner_id:owner,enabled_until:new Date(enabled?Date.now()+minutes*60000:0).toISOString(),...(!enabled?{last_status:"revoked",lease_id:null,lease_until:null}:{})},{onConflict:"owner_id"});
 return !error;
}
export async function claimDeveloperBenchmark(owner:string){
 if(!isCoreOwnerId(owner))return null;
 const lease=randomUUID();
 const {data,error}=await createAdminClient().rpc("nexus_claim_developer_benchmark_v1",{p_owner:owner,p_lease:lease});
 if(error)throw Error("developer_access_unavailable");
 return data===true?lease:null;
}
export async function finishDeveloperBenchmark(owner:string,lease:string,passed:boolean){
 if(!isCoreOwnerId(owner))return;
 // Never overwrite a revocation or a newer lease.
 await createAdminClient().from(TABLE).update({lease_id:null,lease_until:null,last_status:passed?"passed":"failed",last_completed_at:new Date().toISOString()}).eq("owner_id",owner).eq("lease_id",lease).eq("last_status","running");
}

export async function developerLeaseActive(owner:string,lease:string){
 if(!isCoreOwnerId(owner))return false;
 const {data,error}=await createAdminClient().from(TABLE).select("enabled_until,lease_until").eq("owner_id",owner).eq("lease_id",lease).eq("last_status","running").maybeSingle();
 return !error&&!!data&&Date.parse(data.enabled_until)>Date.now()&&Date.parse(data.lease_until)>Date.now();
}
