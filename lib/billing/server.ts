import "server-only";
import {livePaddle,checkoutOpen} from "./paddle-pro";
import {createHmac, timingSafeEqual} from "node:crypto";
import {createAdminClient} from "../../utils/supabase/admin";
import {OPENROUTER_BASE} from "../core/free-catalog";
import {getPremiumCatalog} from "../core/model-router";
import {isCoreAdminId,isCoreOwnerId} from "../core/permissions";
import {offerIds, type Offer} from "./offers";
import {oncePerRequest} from "./request-read.ts";

export function variant(id: Offer) { return process.env["LEMON_VARIANT_" + id.toUpperCase()] || ""; }
export function configured() {
  if(process.env.NEXT_PUBLIC_PADDLE_ENVIRONMENT==="production")return livePaddle(process.env);
  return lemonConfigured();
}
export function lemonConfigured() {
  const variants = offerIds.map(variant);
  return ["test","live"].includes(process.env.NEXUS_BILLING_MODE || "") &&
    Boolean(process.env.LEMON_API_KEY && process.env.LEMON_STORE_ID && process.env.LEMON_WEBHOOK_SECRET) &&
    variants.every(v => /^\d+$/.test(v)) && new Set(variants).size === variants.length;
}
export function signature(input: string | Uint8Array) {
  return createHmac("sha256", process.env.LEMON_WEBHOOK_SECRET!).update(input).digest("hex");
}
export function matches(input: string | Uint8Array, supplied: unknown) {
  return typeof supplied === "string" && /^[\da-f]{64}$/.test(supplied) &&
    timingSafeEqual(Buffer.from(signature(input),"hex"), Buffer.from(supplied,"hex"));
}
export async function lemon(path: string, body?: object) {
  const response = await fetch("https://api.lemonsqueezy.com/v1/" + path, {
    method:body ? "POST":"GET", cache:"no-store", redirect:"error", signal:AbortSignal.timeout(12000),
    headers:{Authorization:"Bearer " + process.env.LEMON_API_KEY, Accept:"application/vnd.api+json","Content-Type":"application/vnd.api+json"},
    ...(body ? {body:JSON.stringify(body)} : {}),
  });
  if (!response.ok) throw new Error("BILLING_PROVIDER");
  return (await response.json()).data;
}
async function readBalance(user: string,readMode:typeof billingMode) {
  if (!configured()) {
    // Free chat windows remain available without a payment provider.
    const free={pro:false,monthly:0,extra:0,pending:0};
    try {
      const {data,error}=await createAdminClient().rpc("nexus_chat_windows",{p_user:user});
      return {...free,limits:error?null:data};
    } catch {return {...free,limits:null};}
  }
  if (!(await readMode())) throw new Error("Billing environment mismatch");
  const {data,error} = await createAdminClient().rpc("nexus_billing_balance",{p_user:user});
  if (error || !data) throw new Error("BILLING_DATABASE");
  return data as {pro:boolean; monthly:number; extra:number; pending:number; spendable:number; limits:unknown};
}

export async function billingMode() {
  const mode = process.env.NEXUS_BILLING_MODE;
  if ((mode !== "test" && mode !== "live") || !configured()) return null;
  try {
    const {data, error} = await createAdminClient().from("nexus_billing_environment")
      .select("mode").eq("id", true).maybeSingle();
    return !error && (!data || data.mode === mode) ? mode : null;
  } catch {
    return null;
  }
}

async function readLimits(){
  return createAdminClient().from("nexus_core_limits").select("paid_enabled,user_budget_microusd,global_budget_microusd").eq("id", true).single();
}

async function readAvailability(adminId:string|undefined,readMode:typeof billingMode,verifiedOwnerId?:string,limits=readLimits) {
  const key = process.env.OPENROUTER_API_KEY || process.env.AI_API_KEY;
  const admin = adminId && isCoreAdminId(adminId) && process.env.NEXUS_BILLING_MODE !== "test" ? adminId : null;
  const modeRead = readMode();
  // Admin eligibility can be evaluated independently of the billing environment.
  // For regular users retain the existing live-mode gate before privileged reads.
  const readLimitsAndGrant=async()=>{
    const db = createAdminClient();
    return Promise.all([
      limits(),
      admin ? (admin===verifiedOwnerId&&isCoreOwnerId(admin)?Promise.resolve({error:null,data:{user_id:admin}}):db.from("nexus_admin_model_access").select("user_id").eq("user_id", admin).maybeSingle()) : null,
    ]);
  };
  const adminRead=key&&admin?readLimitsAndGrant().catch(()=>null):null;
  const mode=await modeRead;
  const unavailable = {mode, paymentsEnabled: mode === "test", premiumModels: [], budget: undefined};
  if (!key || (mode !== "live" && !admin)) return unavailable;
  try {
    const access=adminRead?await adminRead:await readLimitsAndGrant();
    if(!access)return unavailable;
    const [limits, grant]=access;
    if (limits.error || !limits.data) return unavailable;
    const paidEnabled = limits.data.paid_enabled === true;
    const hasGrant = admin !== null && !grant?.error && grant?.data?.user_id === admin;
    if (!hasGrant && !paidEnabled) return unavailable;
    const budget = Number(hasGrant&&admin&&isCoreOwnerId(admin)?limits.data.global_budget_microusd:limits.data.user_budget_microusd);
    if (!Number.isSafeInteger(budget) || budget <= 0) return unavailable;
    const premiumModels = await getPremiumCatalog(process.env.AI_BASE_URL || OPENROUTER_BASE, key);
    return {mode, paymentsEnabled: mode === "live" && paidEnabled && premiumModels.length > 0 && (!livePaddle(process.env)||checkoutOpen(process.env)), premiumModels,
      budget};
  } catch {
    return unavailable;
  }
}

export function balance(user:string){return readBalance(user,billingMode);}
export function billingAvailability(adminId?:string){return readAvailability(adminId,billingMode);}
// One verified environment read per chat request; never share balances, grants or limits across requests.
export function createRequestBillingReader(verifiedOwnerId?:string){
  const readMode=oncePerRequest(billingMode);
  const limits=oncePerRequest(readLimits);
  return {limits,balance:(user:string)=>readBalance(user,readMode),billingAvailability:(adminId?:string)=>readAvailability(adminId,readMode,verifiedOwnerId,limits)};
}

export async function checkEnvironment(){
  const {data,error}=await createAdminClient().rpc("nexus_billing_mode",{p_mode:process.env.NEXUS_BILLING_MODE});
  if(error || data!==true) throw new Error("Billing environment mismatch");
}
