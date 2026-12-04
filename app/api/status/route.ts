import {canvasCloudRolloutAllowed} from "../../../lib/workspace/canvas-cloud";
import {imageHistoryAccessAllowed} from "../../../lib/providers/image-assets";
import {ownerImageQuotaDisabled,imageProviderConfig,OPENROUTER_GENERATION_RESERVATION} from "../../../lib/providers/image-provider";
import { NextResponse } from "next/server";
import { createClient } from "../../../utils/supabase/server";
import { validProviderBase,OPENROUTER_BASE } from "../../../lib/core/free-catalog";
import {giftStatus,giftAvailability} from "../../../lib/billing/gift-pro";
import {balance,billingAvailability} from "../../../lib/billing/server";
import { isCoreAdminId,isCoreOwnerId } from "../../../lib/core/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return NextResponse.json({ error: "Yetkisiz erişim." }, { status: 401 });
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
  const [wallet, billing, gift] = await Promise.all([
    balance(user.id).catch(() => null),
    billingAvailability(adminPro ? user.id : undefined),
    giftStatus(user.id),
  ]);
  const giftBilling=await giftAvailability(gift);
  return NextResponse.json({
    gift,
    model: "auto",
    plan: adminPro || wallet?.pro || gift.active ? "pro" : wallet ? "free" : null,
    wallet,
    premiumEnabled: ((adminPro || wallet?.pro === true) && billing.premiumModels.length > 0) || giftBilling.premiumModels.length > 0,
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
  }, { headers: { "Cache-Control": "private, no-store" } });
}

