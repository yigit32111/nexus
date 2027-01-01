import {publicWallet} from "../../../lib/core/usage-balance";
import {accountJson} from "../../../lib/core/account-http";
import {createClient} from "../../../utils/supabase/server";
import {giftStatus,giftAvailability} from "../../../lib/billing/gift-pro";
import {createRequestBillingReader} from "../../../lib/billing/server";
import {getFreeCatalog,getPremiumCatalog} from "../../../lib/core/model-router";
import {OPENROUTER_BASE,validProviderBase} from "../../../lib/core/free-catalog";
import {isCoreAdminId,isCoreOwnerId} from "../../../lib/core/permissions";
import type {ModelInfo} from "../../../types/nexus";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request?:Request){
 try{
  const supabase=await createClient();
  const {data:{user},error}=await supabase.auth.getUser();
  if(error||!user)return accountJson({error:"Model listesini görmek için giriş yapmalısın."},401);
  if(request&&new URL(request.url).searchParams.get("usage")==="only"){
    const {balance}=createRequestBillingReader();
    const wallet=await balance(user.id).catch(()=>null);
    return accountJson({accountId:user.id,wallet:publicWallet(wallet,isCoreOwnerId(user.id))});
  }
  const base=process.env.AI_BASE_URL||OPENROUTER_BASE;
  const key=process.env.OPENROUTER_API_KEY || process.env.AI_API_KEY;
  if(!key||!validProviderBase(base))return accountJson({models:[],total:0,configured:false,provider:"OPENROUTER",accountId:user.id,note:"Ücretsiz OpenRouter bağlantısı yapılandırılmamış."});
  const adminPro = isCoreAdminId(user.id);
  const {balance,billingAvailability,limits}=createRequestBillingReader();
  // Catalog loading and account reads are independent; retain fresh entitlement checks.
  const [free,paid,wallet,gift] = await Promise.all([
    getFreeCatalog(base,key), getPremiumCatalog(base,key),
    balance(user.id).catch(() => null), giftStatus(user.id),
  ]);
  const models: ModelInfo[] = free.map(m=>({id:m.id,name:m.name,description:"Ücretsiz OpenRouter modeli",contextLength:m.context,free:true,vision:m.vision,nativeVideo:process.env.NEXUS_NATIVE_CLIP_INPUT==="true"&&m.nativeVideo===true,supportedParameters:m.supported})).sort((a,b)=>Number(b.vision)-Number(a.vision)||a.name.localeCompare(b.name));
  const eligible = adminPro || wallet?.pro === true;
  const [billing,giftBilling] = await Promise.all([
    (eligible || (wallet?.extra??0)>0) ? billingAvailability(adminPro ? user.id : undefined) : null,
    giftAvailability(gift,limits),
  ]);
  const plan = eligible || gift.active ? "pro" : wallet ? "free" : null;
  const allowed = new Set([...(billing?.premiumModels??[]),...giftBilling.premiumModels].map(m=>m.id));
  for(const m of paid) models.push({
    id:m.id, name:m.name, contextLength:m.context, free:false, available:allowed.has(m.id), vision:m.vision, supportedParameters:m.supported,
    costPerMillion: {input: m.prompt * 1e6, output: m.completion * 1e6},
  });
  return accountJson({models,total:models.length,configured:true,provider:"OPENROUTER",accountId:user.id,plan,wallet:publicWallet(wallet,isCoreOwnerId(user.id)),hasExtraCredits:(wallet?.extra??0)>0,note:plan==="pro"&&allowed.size===0?"Pro üyeliği etkin, ancak ücretli model erişimi şu anda yapılandırma, katalog veya bütçe nedeniyle kapalı.":undefined,updatedAt:new Date().toISOString()});
 }catch{
  return accountJson({error:"Ücretsiz model kataloğu alınamadı."},502);
 }
}

