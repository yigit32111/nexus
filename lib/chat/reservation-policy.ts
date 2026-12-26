import {isFreeModel,type CatalogModel} from "../core/model-policy.ts";
/** Free routes require explicit zero ceilings for every billable dimension. */
export function zeroPriceCeiling(value:unknown){
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 const prices=value as Record<string,unknown>;
 return ["prompt","completion","request","image"].every(key=>Object.hasOwn(prices,key)&&prices[key]===0)&&
  Object.values(prices).every(price=>price===0);
}
/** Last independent dispatch check also applies to retries and comparisons. */
export function permitsDispatch(automatic:boolean,paidChoice:boolean,quote:{reserve:number;model:CatalogModel}){
 if(paidChoice)return !automatic;
 return quote.reserve===0&&isFreeModel(quote.model);
}
/** Pure reservation policy. Only use with a verified account and server-derived entitlement flags. */
export type ReservationAccess={ownerChat:boolean;giftChoice:boolean;paidChoice:boolean;complimentary:boolean;freeSearchReserved:boolean;retry:boolean};
export type ReservationMode="pre_reserved"|"owner"|"gift"|"wallet"|"complimentary"|"free";
export function reservationMode(access:ReservationAccess):ReservationMode{
 if(access.freeSearchReserved&&!access.retry&&!access.paidChoice)return "pre_reserved";
 if(access.ownerChat)return "owner";
 if(access.giftChoice&&access.paidChoice)return "gift";
 if(access.paidChoice)return access.complimentary?"complimentary":"wallet";
 return "free";
}
export type ReservationCallbacks={
 owner:()=>Promise<boolean>;
 gift:()=>Promise<boolean>;
 wallet:()=>Promise<boolean>;
 complimentary:()=>Promise<boolean>;
 free:()=>Promise<boolean>;
};
export async function reserveCompletion(access:ReservationAccess,callbacks:ReservationCallbacks):Promise<boolean>{
 const mode=reservationMode(access);
 if(mode==="pre_reserved")return true;
 return callbacks[mode]();
}
