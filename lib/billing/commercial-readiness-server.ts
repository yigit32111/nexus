import "server-only";
import {isCoreOwnerId} from "../core/permissions";
import {createAdminClient} from "../../utils/supabase/admin";
import {configured,billingAvailability} from "./server";
import {commercialChecks,commercialSummary,type CommercialInputs} from "./commercial-readiness";
export async function commercialReadiness(owner:string){
 if(!isCoreOwnerId(owner))throw Error("unauthorized");
 const db=createAdminClient();
 const mode=process.env.NEXUS_BILLING_MODE;
 const envMode=mode==="test"||mode==="live"?mode:null;
 const stale=new Date(Date.now()-86400000).toISOString();
 // Only bounded counts and singleton configuration. No user records, keys or checkout calls.
 const [environment,limits,pending,old,subs,catalog]=await Promise.all([
  db.from("nexus_billing_environment").select("mode").eq("id",true).maybeSingle(),
  db.from("nexus_core_limits").select("paid_enabled,user_budget_microusd").eq("id",true).maybeSingle(),
  db.from("nexus_billing_holds").select("id",{count:"exact",head:true}).is("actual",null),
  db.from("nexus_billing_holds").select("id",{count:"exact",head:true}).is("actual",null).lt("created_at",stale),
  db.from("nexus_billing_subscriptions").select("id",{count:"exact",head:true}).in("status",["active","on_trial"]),
  billingAvailability().catch(()=>null)
 ]);
 const actualMode=environment.data?.mode;
 const input:CommercialInputs={
  configured:configured(),envMode,
  dbMode:environment.error?undefined:!environment.data?null:actualMode==="live"||actualMode==="test"?actualMode:undefined,
  paidEnabled:limits.error||typeof limits.data?.paid_enabled!=="boolean"?null:limits.data.paid_enabled,
  budget:!limits.error&&Number.isSafeInteger(Number(limits.data?.user_budget_microusd))?Number(limits.data?.user_budget_microusd):null,
  pendingCount:pending.error?null:pending.count,staleCount:old.error?null:old.count,subscriptions:subs.error?null:subs.count,
  // The availability helper returns an empty list for disabled billing as well as provider failure.
  // Empty cannot distinguish a failed lookup from an empty catalog; label it unknown.
  premiumCount:catalog&&catalog.premiumModels.length?catalog.premiumModels.length:null
 };
 const checks=commercialChecks(input);
 return {checks,summary:commercialSummary(checks),subscriptions:input.subscriptions,checkoutCurrentlyEnabled:catalog?.paymentsEnabled===true,checkedAt:new Date().toISOString()};
}
