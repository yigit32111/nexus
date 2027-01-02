import {fail} from "../route-error";
import {isCoreAdminId} from "../../core/permissions";
import {createCompletionLedger} from "../completion-ledger";
import {createAdminClient} from "../../../utils/supabase/admin";
import {getFreeCatalog} from "../../core/model-router";
import {capChatRequestBudget} from "../../core/model-policy";
import {accountBudgetChoiceConfirmed, subscriptionChatBudget} from "../../core/chat-spending";
import {giftStatus, giftAvailability, inactiveGift} from "../../billing/gift-pro";
import {createRequestBillingReader} from "../../billing/server";
import type {ChatInput} from "./validation";
import type {ChatPlan} from "./planning";
import type {ChatContext} from "./context";

export async function authorizeChatModel(
  input: ChatInput,
  plan: ChatPlan,
  context: ChatContext,
) {
  const {requestId, user, supabase, body, preferences, model} = input;
  const {key, earlyCatalog, ownerChat} = plan;
  const {pdfs, nativeClips, comparison} = context;
  const {timed, addStage} = input.timings;

  const base = (process.env.AI_BASE_URL || "https://openrouter.ai/api/v1").replace(/\/+$/, "");
  // Vision eligibility is enforced by routeModel using verified server catalog metadata.
  const manualChoice = !comparison && model !== "auto";
  const verifiedFree = manualChoice ? (earlyCatalog!==undefined?await earlyCatalog:await timed("catalog",()=>getFreeCatalog(base,key)).catch(()=>null)) : [];
  if (manualChoice && !verifiedFree) return fail("Model kataloğu doğrulanamadı.",503);
  const paidChoice = manualChoice && !verifiedFree?.some(m=>m.id===model);
  if(input.trial.requiresPaid()&&!paidChoice)return fail("Ücretli model doğrulanamadı.",403);
  const adminPro = isCoreAdminId(user.id);
  const billingAccessStarted=Date.now();
  const {balance,billingAvailability}=createRequestBillingReader(ownerChat?user.id:undefined);
  // Independent, read-only entitlement lookups. Reservation/settlement remain unchanged.
  // A verified admin never takes the gift path. Overlap only these read-only
  // admin checks; ordinary users still pass membership checks first.
  const readRemaining=()=>Promise.resolve().then(()=>createAdminClient().rpc(ownerChat?"nexus_core_owner_chat_remaining":"nexus_core_chat_remaining",{p_user:user.id})).catch(()=>({data:null,error:true}));
  const adminAvailability=paidChoice&&adminPro?billingAvailability(user.id).catch(()=>({mode:null,paymentsEnabled:false,premiumModels:[],budget:undefined})):null;
  const adminRemaining=paidChoice&&adminPro?readRemaining():null;
  const [wallet,gift]=await Promise.all([
    paidChoice||(!adminPro&&pdfs.length)?balance(user.id).catch(()=>null):null,
    !adminPro&&(paidChoice||pdfs.length>0)?giftStatus(user.id):inactiveGift,
  ]);
  const giftBilling=paidChoice?await giftAvailability(gift):null;
  const giftChoice=!!giftBilling?.premiumModels.some(candidate=>candidate.id===model);
  const complimentary = ownerChat || (adminPro && !wallet?.pro);
  const extraFunded=paidChoice&&!complimentary&&!giftChoice&&wallet?.pro===false&&wallet.extra>0&&body.useExtra===true;
  const subscriptionFunded=paidChoice&&!complimentary&&!giftChoice&&wallet?.pro===true;
  let paidBudget: number | undefined;
  let accountBudgetApproved=false;
  if(nativeClips.length&&paidChoice)return fail("Doğrudan video analizi yalnızca doğrulanmış ücretsiz modellerde etkin. Ücretli model için kare analizi kullan.",400);
  if (paidChoice) {
    if (!adminPro && !giftChoice && !wallet) return fail("Üyelik şu anda doğrulanamıyor. Auto ile devam edebilirsin.", 503);
    if (!adminPro && !giftChoice && !wallet?.pro && !extraFunded) return fail(wallet?.extra?"Bu model için ek kredi kullanımını onayla.":"Bu model için Pro üyeliği veya ek kredi gerekir.", 403);
    // Ordinary users start these checks after membership validation; admin reads
    // may already be in flight. No reservation is speculative.
    const [{premiumModels,budget},{data:remaining,error:remainingError},saved]=await Promise.all([
      giftChoice && giftBilling ? giftBilling : adminAvailability??billingAvailability(adminPro ? user.id : undefined),
      adminRemaining??readRemaining(),
      preferences.chatSpendingPreference==="account_budget"?Promise.resolve().then(()=>supabase.from("nexus_user_settings").select("prefs").eq("user_id",user.id).abortSignal(AbortSignal.timeout(3000)).maybeSingle()).catch(()=>null):null,
    ]);
    if (!budget || !premiumModels.some(candidate => candidate.id === model)) {
      return fail("Bu ücretli model şu anda kullanılamıyor. Auto ile devam edebilirsin.", 503);
    }
    if (remainingError || remaining == null || !Number.isSafeInteger(Number(remaining))) {
      return fail("Günlük bütçe doğrulanamıyor. Lütfen tekrar dene.",503);
    }
    // Request preference is not sufficient by itself. Read only the authenticated account's saved choice.
    if(preferences.chatSpendingPreference==="account_budget"){
      accountBudgetApproved=!!saved&&!saved.error&&accountBudgetChoiceConfirmed(preferences.chatSpendingPreference,saved.data?.prefs?.chatSpendingPreference);
      if(!accountBudgetApproved)return fail("Harcama tercihi doğrulanamadı. Ayarlardan kaydet veya standart istek sınırını kullan.",409);
    }
    paidBudget = capChatRequestBudget(Math.min(budget,Number(remaining)),accountBudgetApproved);
    // The live credit balance excludes spent and held amounts. Never assume the
    // advertised monthly allowance is still available or silently include extra credit.
    if(subscriptionFunded||extraFunded)paidBudget=subscriptionChatBudget(paidBudget,wallet,body.useExtra===true);
    if (paidBudget <= 0) return fail(subscriptionFunded||extraFunded?"Ücretli kullanım sınırına ulaştın. Kullanım limitlerini kontrol et veya Auto’yu dene.":"Günlük API bütçesi doldu. UTC 00:00'da yenilenir. Auto ile devam edebilirsin.",429);
  }
  addStage("billingAccess",Date.now()-billingAccessStarted);
  const wantStream = body.stream !== false && (!paidChoice || process.env.NEXUS_PAID_STREAMING_ENABLED === "true");
  const {settle,checkUnexpectedCost,costWarning,reservations}=createCompletionLedger({
    userId:user.id,requestId,paidChoice,giftChoice,complimentary,paidBudget,useExtra:body.useExtra===true,addStage
  });

  return {
    base, paidChoice, adminPro, wallet, gift, giftChoice, complimentary, subscriptionFunded,
    paidBudget, accountBudgetApproved, wantStream, settle, checkUnexpectedCost, costWarning, reservations,
  };
}

export type ModelAccess = Exclude<Awaited<ReturnType<typeof authorizeChatModel>>, Response>;
