import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {createAdminClient} from "../../../../utils/supabase/admin";
import {createReconciliationPreviewHandler} from "../../../../lib/billing/reconciliation-preview-http";
import {MAX_RECONCILIATION_PREVIEW,RECONCILIATION_MIN_AGE_MS,previewWalletReconciliation} from "../../../../lib/billing/reconciliation-preview";
import {lookupGenerationCost} from "../../../../lib/chat/provider-cost-verification";
import {OPENROUTER_BASE,validProviderBase} from "../../../../lib/core/free-catalog";
export const runtime="nodejs";
export const dynamic="force-dynamic";
// The existing handler serializes owner requests. Restarting a process restarts the scan.
let after:{createdAt:string;id:string}|undefined;
export const POST=createReconciliationPreviewHandler({
 env:process.env,
 verifiedUser:getCoreAdmin,
 isOwner:isCoreOwnerId,
 async preview(signal){
  const key=process.env.OPENROUTER_API_KEY||process.env.AI_API_KEY;
  if(!key||!validProviderBase(process.env.AI_BASE_URL||OPENROUTER_BASE))throw Error("provider_unavailable");
  const db=createAdminClient();
  const now=Date.now();
  const cutoff=new Date(now-RECONCILIATION_MIN_AGE_MS).toISOString();
  let query=db.from("nexus_billing_holds").select("id,user_id,model,created_at,actual")
    .is("actual",null).lte("created_at",cutoff).order("created_at",{ascending:true}).order("id",{ascending:true});
  if(after)query=query.or(`created_at.gt.${after.createdAt},and(created_at.eq.${after.createdAt},id.gt.${after.id})`);
  const {data:holds,error}=await query.limit(MAX_RECONCILIATION_PREVIEW).abortSignal(AbortSignal.any([signal,AbortSignal.timeout(2500)]));
  if(error||!Array.isArray(holds)||holds.length>MAX_RECONCILIATION_PREVIEW)throw Error("holds_unavailable");
  if(!holds.length){after=undefined;return previewWalletReconciliation([],()=>Promise.resolve({verified:false,reason:"unavailable"}),{now,signal});}
  const ids=holds.map(h=>h.id);
  const querySignal=AbortSignal.any([signal,AbortSignal.timeout(2500)]);
  const [usage,links]=await Promise.all([
   db.from("nexus_usage_logs").select("id,user_id,model,provider,feature,cost_microusd").in("id",ids).limit(MAX_RECONCILIATION_PREVIEW).abortSignal(querySignal),
   db.from("nexus_provider_generation_links").select("operation_id,provider_generation_id").in("operation_id",ids).limit(MAX_RECONCILIATION_PREVIEW).abortSignal(querySignal)
  ]);
  if(usage.error||links.error||!Array.isArray(usage.data)||!Array.isArray(links.data))throw Error("correlation_unavailable");
  const usageRows=usage.data,linkRows=links.data;
  if(new Set(usageRows.map(u=>u.id)).size!==usageRows.length||new Set(linkRows.map(l=>l.operation_id)).size!==linkRows.length)throw Error("duplicate_correlation");
  const report=await previewWalletReconciliation(holds.map(h=>{
   const u=usageRows.find(u=>u.id===h.id),l=linkRows.find(l=>l.operation_id===h.id);
   return {operationId:h.id,userId:h.user_id,model:h.model,createdAt:h.created_at,actual:h.actual,
    usage:u?{operationId:u.id,userId:u.user_id,model:u.model,provider:u.provider,feature:u.feature,costMicrousd:u.cost_microusd}:null,
    link:l?{operationId:l.operation_id,generationId:l.provider_generation_id}:null};
  }),(id,model,requestSignal)=>lookupGenerationCost(id,model,key,requestSignal),{now,signal});
  if(!signal.aborted && !report.deferred){
   const last=holds[holds.length-1];
   after=holds.length===MAX_RECONCILIATION_PREVIEW?{createdAt:last.created_at,id:last.id}:undefined;
  }
  return report;
 }
});
