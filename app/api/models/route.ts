import {NextResponse} from "next/server";
import {createClient} from "../../../utils/supabase/server";
import {giftStatus,giftAvailability} from "../../../lib/billing/gift-pro";
import {balance,billingAvailability} from "../../../lib/billing/server";
import {getFreeCatalog,getPremiumCatalog} from "../../../lib/core/model-router";
import {OPENROUTER_BASE,validProviderBase} from "../../../lib/core/free-catalog";
import {isCoreAdminId} from "../../../lib/core/permissions";
import type {ModelInfo} from "../../../types/nexus";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(){
 try{
  const supabase=await createClient();
  const {data:{user},error}=await supabase.auth.getUser();
  if(error||!user)return NextResponse.json({error:"Model listesini görmek için giriş yapmalısın."},{status:401});
  const base=process.env.AI_BASE_URL||OPENROUTER_BASE;
  const key=process.env.OPENROUTER_API_KEY || process.env.AI_API_KEY;
  if(!key||!validProviderBase(base))return NextResponse.json({models:[],total:0,configured:false,provider:"OPENROUTER",note:"Ücretsiz OpenRouter bağlantısı yapılandırılmamış."},{headers:{"Cache-Control":"private, no-store"}});
  const models: ModelInfo[] = (await getFreeCatalog(base,key)).map(m=>({id:m.id,name:m.name,description:"Ücretsiz OpenRouter modeli",contextLength:m.context,free:true,vision:m.vision,supportedParameters:m.supported})).sort((a,b)=>Number(b.vision)-Number(a.vision)||a.name.localeCompare(b.name));
  const adminPro = isCoreAdminId(user.id);
  const eligible = adminPro || (await balance(user.id).catch(() => null))?.pro === true;
  const paid = await getPremiumCatalog(base,key);
  const billing = eligible ? await billingAvailability(adminPro ? user.id : undefined) : null;
  const gift=await giftAvailability(await giftStatus(user.id));
  const allowed = new Set([...(billing?.premiumModels??[]),...gift.premiumModels].map(m=>m.id));
  for(const m of paid) models.push({
    id:m.id, name:m.name, contextLength:m.context, free:false, available:allowed.has(m.id), vision:m.vision, supportedParameters:m.supported,
    costPerMillion: {input: m.prompt * 1e6, output: m.completion * 1e6},
  });
  return NextResponse.json({models,total:models.length,configured:true,provider:"OPENROUTER",updatedAt:new Date().toISOString()},{headers:{"Cache-Control":"private, no-store"}});
 }catch{
  return NextResponse.json({error:"Ücretsiz model kataloğu alınamadı."},{status:502});
 }
}

