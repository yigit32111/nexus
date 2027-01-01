import {publicWallet} from "../../../lib/core/usage-balance";
import {canvasCloudRolloutAllowed} from "../../../lib/workspace/canvas-cloud";
import {imageHistoryAccessAllowed} from "../../../lib/providers/image-assets";
import {ownerImageQuotaDisabled,imageProviderConfig,OPENROUTER_GENERATION_RESERVATION} from "../../../lib/providers/image-provider";
import {accountJson} from "../../../lib/core/account-http";
import { createClient } from "../../../utils/supabase/server";
import { validProviderBase,OPENROUTER_BASE } from "../../../lib/core/free-catalog";
import {giftStatus,giftAvailability} from "../../../lib/billing/gift-pro";
import {createRequestBillingReader} from "../../../lib/billing/server";
import { isCoreAdminId,isCoreOwnerId } from "../../../lib/core/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
 try {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return accountJson({ error: "Yetkisiz erişim." },401);
  }

  const base = (process.env.AI_BASE_URL || "https://openrouter.ai/api/v1").toLowerCase();
  const provider = base.includes("groq")
    ? "GROQ"
    : base.includes("generativelanguage")
    ? "GEMINI"
    : base.includes("openrouter")
    ? "OPENROUTER"
    : base.includes("openai")
    ? "OPENAI"
    : "CUSTOM AI";

  const adminPro = isCoreAdminId(user.id);
  const {balance,billingAvailability,limits}=createRequestBillingReader();
  // Only gift status gates the gift catalog. The wallet and regular grants are independent.
  const giftRead=giftStatus(user.id);
  const [wallet, billing, gift, giftBilling] = await Promise.all([
    balance(user.id).catch(() => null),
    billingAvailability(adminPro ? user.id : undefined),
    giftRead, giftRead.then(gift=>giftAvailability(gift,limits)),
  ]);
  return accountJson({
    byok: process.env.NEXUS_BYOK_ENABLED==="true",
    gift:{active:gift.active,expiresAt:gift.expiresAt},
    model: "auto",
    plan: adminPro || wallet?.pro || gift.active ? "pro" : wallet ? "free" : null,
    wallet:publicWallet(wallet,isCoreOwnerId(user.id)),
    premiumEnabled: ((adminPro || wallet?.pro === true || (wallet?.extra??0)>0) && billing.premiumModels.length > 0) || giftBilling.premiumModels.length > 0,
    paymentsEnabled: billing.paymentsEnabled,
    provider,
    isAdmin: adminPro,
    imageQuotaDisabled: isCoreOwnerId(user.id)&&ownerImageQuotaDisabled(imageProviderConfig()),
    imageGenerationReservation: isCoreOwnerId(user.id)&&imageProviderConfig()?.name==="openrouter"?OPENROUTER_GENERATION_RESERVATION:250000,
    imageStudioEnabled: isCoreOwnerId(user.id)&&Boolean(imageProviderConfig()),
    canvasCloudEnabled: canvasCloudRolloutAllowed(process.env,user,isCoreOwnerId(user.id)),
    imageHistoryEnabled: imageHistoryAccessAllowed(process.env,user.id,isCoreOwnerId(user.id),user.is_anonymous===true),
    accountId: user.id,
    configured: Boolean((process.env.OPENROUTER_API_KEY || process.env.AI_API_KEY)
      && validProviderBase(process.env.AI_BASE_URL||OPENROUTER_BASE)),
  });
 }catch{
  return accountJson({error:"Hesap durumu şu anda alınamıyor."},503);
 }
}

