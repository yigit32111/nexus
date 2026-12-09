import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {createAdminClient} from "../../../../utils/supabase/admin";
import {checkOwnerFreeCorrelation} from "../../../../lib/chat/correlation-canary-check";
import {lookupGenerationCost} from "../../../../lib/chat/provider-cost-verification";
import {validSpecialOrigin} from "../../../../lib/providers/special-origin";
import {FixedWindowRateGate} from "../../../../lib/core/fixed-window-rate-gate";
import {OPENROUTER_BASE,validProviderBase} from "../../../../lib/core/free-catalog";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const gate=new FixedWindowRateGate(1,60000);
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}});
export async function POST(req:Request){
 const user=await getCoreAdmin().catch(()=>null);
 if(!user||user.is_anonymous===true||!isCoreOwnerId(user.id))return reply({error:"unauthorized"},401);
 if(process.env.NEXUS_PROVIDER_GENERATION_OWNER_CANARY_ENABLED!=="true")return reply({error:"disabled"},503);
 if(!validSpecialOrigin(req,{NEXT_PUBLIC_APP_URL:process.env.NEXT_PUBLIC_APP_URL,RENDER_EXTERNAL_URL:process.env.RENDER_EXTERNAL_URL}))return reply({error:"invalid_origin"},403);
 if(req.body!==null||new URL(req.url).search||req.signal.aborted)return reply({error:"invalid_request"},400);
 if(!gate.allow(user.id))return reply({error:"rate_limited"},429);
 const key=process.env.OPENROUTER_API_KEY||process.env.AI_API_KEY;
 if(!key||!validProviderBase(process.env.AI_BASE_URL||OPENROUTER_BASE))return reply({error:"unavailable"},503);
 try{
  const db=createAdminClient();
  const signal=AbortSignal.any([req.signal,AbortSignal.timeout(12000)]);
  const {data:usage,error}=await db.from("nexus_usage_logs").select("id,user_id,model,provider,feature,cost_microusd")
   .eq("user_id",user.id).eq("provider","OPENROUTER").eq("feature","chat").eq("cost_microusd",0)
   .like("model","%:free").gte("created_at",new Date(Date.now()-24*60*60*1000).toISOString())
   .order("created_at",{ascending:false}).order("id",{ascending:false}).limit(1).abortSignal(signal).maybeSingle();
  if(error)throw Error("usage_unavailable");
  if(!usage)return reply({mode:"owner_free_metadata",status:"no_candidate"});
  const {data:link,error:linkError}=await db.from("nexus_provider_generation_links").select("operation_id,provider_generation_id").eq("operation_id",usage.id).abortSignal(signal).maybeSingle();
  if(linkError)throw Error("link_unavailable");
  return reply(await checkOwnerFreeCorrelation(user.id,usage,link,(id,model,s)=>lookupGenerationCost(id,model,key,s),signal));
 }catch{return reply({error:"unavailable"},503);}
}
