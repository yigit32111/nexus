import {buildVideoRequest,type VideoModel} from "./video-catalog.ts";
type VideoRequest=NonNullable<ReturnType<typeof buildVideoRequest>>;
// All amounts are integer millionths of USD. A catalog SKU is NOT a verified quote.
const validMoney=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
const MAX_QUOTE_AGE_MS=60_000;
export type VerifiedVideoQuote={
 request:VideoRequest;
 upperBoundMicrousd:number;
 issuedAt:number;
 expiresAt:number;
};
function sameRequest(a:VideoRequest,b:VideoRequest){
 return a.model===b.model&&a.prompt===b.prompt&&a.duration===b.duration&&a.aspect_ratio===b.aspect_ratio&&a.resolution===b.resolution&&a.generate_audio===b.generate_audio;
}
/** Caller supplies a trusted server-side, independently verified price bound.
 * Never build this quote from a client amount or ambiguous catalog metadata.
 * The final reservation must be atomic in the authoritative billing ledger. */
export function videoReservation(input:unknown,models:readonly VideoModel[],quote:VerifiedVideoQuote|null,limits:{wallet:number;daily:number;global:number;perRequest:number},now=Date.now()){
 const request=buildVideoRequest(input,models);
 if(!request||!quote||!Number.isSafeInteger(now)||!Number.isSafeInteger(quote.issuedAt)||!Number.isSafeInteger(quote.expiresAt)||quote.issuedAt>now||quote.expiresAt<=now||now-quote.issuedAt>MAX_QUOTE_AGE_MS||quote.expiresAt-quote.issuedAt>MAX_QUOTE_AGE_MS)return null;
 if(!sameRequest(request,quote.request)||!validMoney(quote.upperBoundMicrousd)||quote.upperBoundMicrousd===0)return null;
 if(![limits.wallet,limits.daily,limits.global,limits.perRequest].every(validMoney))return null;
 const cap=Math.min(limits.wallet,limits.daily,limits.global,limits.perRequest);
 if(quote.upperBoundMicrousd>cap)return null;
 return {request,reservedMicrousd:quote.upperBoundMicrousd};
}
export type VideoSettlement={action:"retain"}|{action:"settle";actualMicrousd:number}|{action:"review_overrun";actualMicrousd:number};
 /** Only independently verified final costs may settle a reservation.
  * Failed/cancelled jobs are not assumed free. Unknown costs retain the hold. */
export function videoSettlement(reservedMicrousd:unknown,actualMicrousd:unknown,finalVerified:boolean):VideoSettlement{
 if(!finalVerified||!validMoney(reservedMicrousd)||reservedMicrousd===0||!validMoney(actualMicrousd))return {action:"retain"};
 if(actualMicrousd>reservedMicrousd)return {action:"review_overrun",actualMicrousd};
 return {action:"settle",actualMicrousd};
}
