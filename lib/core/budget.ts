import "server-only";
import {createAdminClient} from "../../utils/supabase/admin";
import {isCoreOwnerId} from "./permissions";
export async function reserveRequest(userId:string,feature:"chat"|"image",cost:number){
  if(!Number.isSafeInteger(cost)||cost<0||cost>100000000)return false;
  const {data,error}=await createAdminClient().rpc("nexus_reserve_request",{p_user:userId,p_feature:feature,p_cost:cost});
  if(error)throw new Error("CORE_QUOTA_UNAVAILABLE");
  return data===true;
}
export async function hasOwnerChatAccess(userId:string){
  if(!isCoreOwnerId(userId))return false;
  const {data,error}=await createAdminClient().from("nexus_admin_model_access").select("user_id").eq("user_id",userId).maybeSingle();
  return !error&&data?.user_id===userId;
}
export async function reserveOwnerChat(userId:string,requestId:string|null,cost:number){
  if(!isCoreOwnerId(userId)||!Number.isSafeInteger(cost)||cost<0||cost>100000000)return false;
  const {data,error}=await createAdminClient().rpc("nexus_core_owner_chat_reserve",{p_user:userId,p_request:requestId,p_cost:cost});
  if(error)throw new Error("CORE_QUOTA_UNAVAILABLE");
  return data===true;
}
export function reportedCost(usage:any):number|undefined {
  const cost=usage?.cost;
  if(typeof cost!=="number"||!Number.isFinite(cost)||cost<0||cost>1000000)return undefined;
  return Math.ceil(cost*1e6);
}
