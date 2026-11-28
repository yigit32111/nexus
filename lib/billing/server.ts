import "server-only";
import {createHmac, timingSafeEqual} from "node:crypto";
import {createAdminClient} from "../../utils/supabase/admin";
import {OPENROUTER_BASE} from "../core/free-catalog";
import {getPremiumCatalog} from "../core/model-router";
import {offerIds, type Offer} from "./offers";

export function variant(id: Offer) { return process.env["LEMON_VARIANT_" + id.toUpperCase()] || ""; }
export function configured() {
  const variants = offerIds.map(variant);
  return ["test","live"].includes(process.env.NEXUS_BILLING_MODE || "") &&
    Boolean(process.env.LEMON_API_KEY && process.env.LEMON_STORE_ID && process.env.LEMON_WEBHOOK_SECRET) &&
    variants.every(v => /^\d+$/.test(v)) && new Set(variants).size === variants.length;
}
export function signature(input: string) {
  return createHmac("sha256", process.env.LEMON_WEBHOOK_SECRET!).update(input).digest("hex");
}
export function matches(input: string, supplied: unknown) {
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
export async function balance(user: string) {
  if (!configured()) return {pro:false, monthly:0, extra:0, pending:0};
  if (!(await billingMode())) throw new Error("Billing environment mismatch");
  const {data,error} = await createAdminClient().rpc("nexus_billing_balance",{p_user:user});
  if (error || !data) throw new Error("BILLING_DATABASE");
  return data as {pro:boolean; monthly:number; extra:number; pending:number};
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

async function availablePremiumModels() {
  const key = process.env.OPENROUTER_API_KEY || process.env.AI_API_KEY;
  if (!key) return [];
  try {
    const {data, error} = await createAdminClient().from("nexus_core_limits")
      .select("paid_enabled").eq("id", true).single();
    if (error || data?.paid_enabled !== true) return [];
    return await getPremiumCatalog(process.env.AI_BASE_URL || OPENROUTER_BASE, key);
  } catch {
    return [];
  }
}

export async function billingAvailability(adminPro = false) {
  const mode = await billingMode();
  const adminModelsEnabled = adminPro && process.env.NEXUS_BILLING_MODE !== "test";
  const premiumModels = mode === "live" || adminModelsEnabled ? await availablePremiumModels() : [];
  return {mode, paymentsEnabled: mode === "test" || (mode === "live" && premiumModels.length > 0), premiumModels};
}

export async function checkEnvironment(){
  const {data,error}=await createAdminClient().rpc("nexus_billing_mode",{p_mode:process.env.NEXUS_BILLING_MODE});
  if(error || data!==true) throw new Error("Billing environment mismatch");
}
