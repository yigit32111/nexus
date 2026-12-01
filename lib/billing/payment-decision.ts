import {offers,type Offer} from "./offers.ts";
export type PaymentDecision={action:"ignore"}|{action:"retry"}|{action:"grant";allowance:number;fullRefund:boolean};
/** Only authenticated provider payloads may reach this decision. No provider calls or mutation. */
export function paymentDecision(sku:Offer,event:string,attributes:unknown):PaymentDecision{
 if(!attributes||typeof attributes!=="object"||Array.isArray(attributes))return {action:"retry"};
 const a=attributes as Record<string,unknown>;
 const offer=offers[sku];
 if(a.currency!=="TRY")return {action:"ignore"};
 const refundEvent=event==="order_refunded"||event==="subscription_payment_refunded";
 const full=a.refunded===true||a.status==="refunded";
 const partial=a.status==="partial_refund";
 const total=a.total;
 if(typeof total!=="number"||!Number.isSafeInteger(total)||total<offer.price*100)return {action:"ignore"};
 const returned=a.refunded_amount??0;
 if(typeof returned!=="number"||!Number.isSafeInteger(returned)||returned<0||returned>total)return {action:"retry"};
 if(full||returned===total)return {action:"grant",allowance:0,fullRefund:true};
 if(refundEvent||partial){
  if(returned===0)return {action:"retry"};
 }else if(a.status!=="paid")return {action:"ignore"};
 // Cumulative provider refund amount prevents delayed paid events from restoring returned credits.
 const allowance=Number(BigInt(offer.allowance)*BigInt(total-returned)/BigInt(total));
 return {action:"grant",allowance,fullRefund:false};
}
