import {type Provider,type Budget,type Rate,type Turn,PersonalError} from "../types.ts";
import {textRates,validUntil} from "./text-rates.ts";
import {estimateCost} from "../providers/adapter.ts";
export const defaults:Budget={daily:null,monthly:null,perRequest:null,threshold:90,paused:false};
export function parseBudget(value:unknown):Budget{
 if(!value||typeof value!=="object")throw new PersonalError("BUDGET_EXCEEDED");
 const {daily,monthly,perRequest,threshold,paused}=value as Budget;
 if(![50,75,90,100].includes(threshold)||typeof paused!=="boolean"||
    ![daily,monthly,perRequest].every(n=>n===null||Number.isSafeInteger(n)&&n>=0&&n<=1e12))throw new PersonalError("BUDGET_EXCEEDED");
 return {daily,monthly,perRequest,threshold,paused};
}
// Operator-reviewed upper bounds in USD per million tokens, including add-ons.
export function ceiling(provider:Provider,id:string,config:string|undefined,now=Date.now()):Rate|undefined{
 try{
  const key=provider+"/"+id;
  // An explicit operator table replaces the entire fallback, including {}.
  if(!config)return now<Date.parse(validUntil)?textRates[key]:undefined;
  const {input,output,expires}=JSON.parse(config)[key];
  if([input,output].every(v=>Number.isFinite(v)&&v>=0&&v<=100000)&&typeof expires==="string"&&/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)?$/.test(expires)&&Date.parse(expires)>now)return {input,output};
 }catch{/* unknown price */}
}
export function quote(rate:Rate|undefined,turns:Turn[],context?:number){
 const bytes=Buffer.byteLength(JSON.stringify(turns));
 const tokens=bytes+turns.length*32+256;
 if(bytes>131072||context&&tokens+1024>context)throw new PersonalError("UNSUPPORTED_CAPABILITY");
 return estimateCost(rate,tokens,1024);
}
export function credential(value:unknown){
 if(typeof value!=="string"||!(/^[!-~]{12,1024}$/).test(value))throw new PersonalError("INVALID_API_KEY");
 return value;
}
