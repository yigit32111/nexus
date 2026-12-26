import "server-only";
import {createAdminClient} from "../../utils/supabase/admin";
import {getPremiumCatalog} from "../core/model-router";
import {OPENROUTER_BASE,validProviderBase} from "../core/free-catalog";
export type GiftStatus={active:boolean;remaining:number;expiresAt:string|null};
export const inactiveGift:GiftStatus={active:false,remaining:0,expiresAt:null};
export function giftEnabled(){return process.env.NEXUS_GIFT_PRO_ENABLED==="true"&&process.env.NEXUS_BILLING_MODE!=="test";}
export async function giftStatus(userId:string):Promise<GiftStatus>{
 if(!giftEnabled())return inactiveGift;
 try{
 const {data,error}=await createAdminClient().rpc("nexus_gift_pro_status",{p_user:userId});
 if(error||data?.active!==true||!Number.isSafeInteger(data.remaining)||data.remaining<0||data.remaining>2000000||typeof data.expiresAt!=="string"||!(Date.parse(data.expiresAt)>Date.now()))return inactiveGift;
 return {active:true,remaining:data.remaining,expiresAt:data.expiresAt};
 }catch{return inactiveGift}
}
export async function giftAvailability(gift:GiftStatus,limits?:()=>Promise<{data:{user_budget_microusd:unknown}|null;error:unknown}>){
 const key=process.env.OPENROUTER_API_KEY||process.env.AI_API_KEY;
 const base=process.env.AI_BASE_URL||OPENROUTER_BASE;
 if(!giftEnabled()||!gift.active||gift.remaining<=0||!key||!validProviderBase(base))return {premiumModels:[],budget:0};
 try{
 const {data,error}=limits?await limits():await createAdminClient().from("nexus_core_limits").select("user_budget_microusd").eq("id",true).single();
 const budget=Math.min(gift.remaining,Number(data?.user_budget_microusd),500000);
 if(error||!Number.isSafeInteger(budget)||budget<=0)return {premiumModels:[],budget:0};
 return {premiumModels:await getPremiumCatalog(base,key),budget};
 }catch{return {premiumModels:[],budget:0}}
}
