import "server-only";
import { createAdminClient } from "../../utils/supabase/admin";
import { isCoreAdminId, isCoreOwnerId } from "../core/permissions";
import { publicWallet, type PublicWallet } from "../core/usage-balance";
import { giftEnabled } from "./gift-pro";
import { createRequestBillingReader } from "./server";
import { accountJson } from "../core/account-http";
import { trialNotice } from "../core/usage-balance";

function trialDatabase() {
  return createAdminClient((url, opts) =>
    fetch(url, { ...opts, cache: "no-store", signal: AbortSignal.timeout(3500) }),
  );
}

async function trial(user: string, request: string | null) {
  const { data, error } = await trialDatabase().rpc("nexus_free_trial", {
    p_user: user,
    p_request: request,
    p_gifts: giftEnabled(),
  });
  if (error || !Number.isInteger(data) || data < -2 || data > (request ? 4 : 5))
    throw Error("TRIAL_STORE");
  return Number(data);
}

export async function accountWallet(
  user: string,
  raw: Parameters<typeof publicWallet>[0],
): Promise<PublicWallet | null> {
  const wallet = publicWallet(raw, isCoreOwnerId(user));
  if (!wallet || wallet.pro || isCoreAdminId(user)) return wallet;
  const left = await trial(user, null).catch(() => null);
  if (left === -2) return wallet;
  return { ...wallet, limits: null, trialLeft: left !== null && left >= 0 ? left : null };
}

// A paid pack must still work after free trials. Neither a client-supplied
// model ID nor the extra-credit flag is sufficient evidence of paid access.
async function fundedPack(user: string, model: string) {
  const { balance, billingAvailability } = createRequestBillingReader();
  const wallet = await balance(user);
  if (wallet.pro || !wallet.extra) return false;
  const catalog = await billingAvailability();
  return catalog.premiumModels.some((item) => item.id === model);
}

export function createFreeTrial(request: string) {
  let held: string | undefined;
  let pack = false;
  return {
    async admit(user: string, model: string, extra: boolean) {
      if (isCoreAdminId(user)) return;
      try {
        if (extra && model !== "auto" && (await fundedPack(user, model))) {
          pack = true;
          return;
        }
        const left = await trial(user, request);
        if (left === -1) return accountJson({ error: trialNotice, code: "trial_exhausted" }, 402);
        if (left >= 0) held = user;
      } catch {
        return accountJson(
          { error: "Deneme hakkın doğrulanamadı. Lütfen tekrar dene.", code: "trial_unavailable" },
          503,
        );
      }
    },
    requiresPaid() {
      return pack;
    },
    dispatched() {
      held = undefined;
    },
    async release() {
      if (!held) return;
      // Local answers and failures before a successful provider response do
      // not spend a slot. A caller cannot choose or refund a request ID.
      try {
        const { error } = await trialDatabase()
          .from("nexus_free_trials")
          .delete()
          .eq("user_id", held)
          .eq("request_id", request);
        if (error) throw Error();
      } catch {
        console.error("NEXUS TRIAL RELEASE FAILED", request);
      }
    },
  };
}
