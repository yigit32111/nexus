import {getCoreAdmin,isCoreOwnerId,isCoreAdminId} from "../../../../lib/core/permissions";
import {giftEnabled} from "../../../../lib/billing/gift-pro";
import {parseGiftAction} from "../../../../lib/billing/gift-policy";
import {readJsonLimited} from "../../../../lib/core/request-guard";
import {createAdminClient} from "../../../../utils/supabase/admin";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(req:Request){
 const owner=await getCoreAdmin().catch(()=>null);
 if(!owner||!isCoreOwnerId(owner.id))return reply({error:"unauthorized"},401);
 if(req.headers.get("origin")!==new URL(process.env.NEXT_PUBLIC_APP_URL||req.url).origin)return reply({error:"invalid_origin"},403);
 const body=await readJsonLimited(req,512,4000);
 if(!body.ok)return reply({error:"invalid_request"},body.status);
 const action=parseGiftAction(body.value);
 if(!action)return reply({error:"invalid_request"},400);
 if(isCoreAdminId(action.userId))return reply({error:"target_admin"},400);
 if(action.action==="grant"&&!giftEnabled())return reply({error:"gift_feature_disabled"},503);
 try{
 const db=createAdminClient();
 const {data,error}=action.action==="grant"?await db.rpc("nexus_gift_pro_grant",{p_owner:owner.id,p_user:action.userId,p_days:action.days,p_amount:action.amount}):await db.rpc("nexus_gift_pro_revoke",{p_owner:owner.id,p_user:action.userId});
 if(error){
  const code=typeof error.code==="string"&&/^[A-Z0-9]{5,12}$/.test(error.code)?error.code:"unknown";
  console.error("NEXUS GIFT PRO RPC ERROR",code);
  return reply({error:"gift_store_unavailable"},503);
 }
 if(data!==true)return reply({error:"gift_action_conflict"},409);
 return reply({ok:true,action:action.action});
 }catch{return reply({error:"gift_store_unavailable"},503)}
}
