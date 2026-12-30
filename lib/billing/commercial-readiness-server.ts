import "server-only";
import {paddleChecks} from "./paddle-readiness";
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
 const [environment,limits,pending,old,subs,catalog,core,gift,credit,correlation]=await Promise.all([
  db.from("nexus_billing_environment").select("mode").eq("id",true).abortSignal(AbortSignal.timeout(2500)).maybeSingle(),
  db.from("nexus_core_limits").select("paid_enabled,user_budget_microusd").eq("id",true).abortSignal(AbortSignal.timeout(2500)).maybeSingle(),
  db.from("nexus_billing_holds").select("id",{count:"exact",head:true}).is("actual",null).abortSignal(AbortSignal.timeout(2500)),
  db.from("nexus_billing_holds").select("id",{count:"exact",head:true}).is("actual",null).lt("created_at",stale).abortSignal(AbortSignal.timeout(2500)),
  db.from("nexus_billing_subscriptions").select("id",{count:"exact",head:true}).in("status",["active","on_trial"]).abortSignal(AbortSignal.timeout(2500)),
  billingAvailability().catch(()=>null),
  db.from("nexus_core_chat_holds").select("id",{count:"exact",head:true}).is("actual",null).abortSignal(AbortSignal.timeout(2500)),
  db.from("nexus_gift_pro_holds").select("request_id",{count:"exact",head:true}).is("actual",null).abortSignal(AbortSignal.timeout(2500)),
  db.from("nexus_credit_reservations").select("request_id",{count:"exact",head:true}).is("actual_microusd",null).abortSignal(AbortSignal.timeout(2500)),
  db.from("nexus_provider_generation_links").select("operation_id",{count:"exact",head:true}).limit(1).abortSignal(AbortSignal.timeout(2500))
 ]);
 const actualMode=environment.data?.mode;
 const input:CommercialInputs={
  configured:configured(),envMode,
  dbMode:environment.error?undefined:!environment.data?null:actualMode==="live"||actualMode==="test"?actualMode:undefined,
  paidEnabled:limits.error||typeof limits.data?.paid_enabled!=="boolean"?null:limits.data.paid_enabled,
  budget:!limits.error&&limits.data?.user_budget_microusd!=null&&Number.isSafeInteger(Number(limits.data.user_budget_microusd))&&Number(limits.data.user_budget_microusd)>=0?Number(limits.data?.user_budget_microusd):null,
  pendingCount:pending.error?null:pending.count,staleCount:old.error?null:old.count,subscriptions:subs.error?null:subs.count,
  corePending:core.error?null:core.count,giftPending:gift.error?null:gift.count,creditPending:credit.error?null:credit.count,
  correlationReadable:correlation.error?["42P01","PGRST205"].includes(correlation.error.code)?false:null:true,
  correlationEnabled:process.env.NEXUS_PROVIDER_GENERATION_LOG_ENABLED==="true",
  // The availability helper returns an empty list for disabled billing as well as provider failure.
  // Empty cannot distinguish a failed lookup from an empty catalog; label it unknown.
  premiumCount:catalog&&catalog.premiumModels.length?catalog.premiumModels.length:null
 };
 const checks=commercialChecks(input);
 checks.push(...paddleChecks(process.env,catalog?.paymentsEnabled));
 return {checks,summary:commercialSummary(checks),subscriptions:input.subscriptions,checkoutCurrentlyEnabled:catalog?.paymentsEnabled===true,checkedAt:new Date().toISOString()};
}
