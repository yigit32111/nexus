import "server-only";
import {balance} from "./server";
import {giftStatus} from "./gift-pro";
import {isCoreAdminId} from "../core/permissions";
import {accountJson} from "../core/account-http";

export async function hasWorkAccess(id:string){
 if(!id)return false;
 if(isCoreAdminId(id))return true;
 const [wallet,gift]=await Promise.all([balance(id).catch(()=>null),giftStatus(id)]);
 return wallet?.pro===true||gift.active===true;
}
export function workRequired(){
 return accountJson({error:"Çalışma modunu kullanmak için Pro veya Pro Plus aboneliği gerekiyor.",code:"subscription_required",plans:"/plans"},403);
}
