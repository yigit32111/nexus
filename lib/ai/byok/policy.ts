import {isProvider,validModel,type Provider,type Budget,type Rate,type Turn,PersonalError} from "../types.ts";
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
type ReviewedRate=Rate&{expiresAt:number};
export function priceTable(config:string|undefined,now=Date.now()){
 const table=new Map<string,ReviewedRate>();
 // An explicit operator table replaces the entire fallback, including {}.
 const source:unknown=config?parseTable(config):textRates;
 if(!source||typeof source!=="object"||Array.isArray(source))return table;
 for(const [key,value] of Object.entries(source)){
  const [provider,...parts]=key.split("/");
  if(!isProvider(provider)||!validModel(parts.join("/"))||!value||typeof value!=="object")continue;
  const {input,output,expires}=value;
  if(![input,output].every(v=>Number.isFinite(v)&&v>=0&&v<=100000))continue;
  const end=config?expires:validUntil;
  if(typeof end!=="string"||!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)?$/.test(end))continue;
  const expiresAt=Date.parse(end);
  // Date.parse silently rolls impossible dates and 24:00 into the next day.
  if(expiresAt>now&&new Date(expiresAt).toISOString().slice(0,10)===end.slice(0,10))
   table.set(key,{input,output,expiresAt});
 }
 return table;
}
function parseTable(config:string):unknown{
 try{return JSON.parse(config);}catch{return null;}
}
export function rateFor(table:ReadonlyMap<string,ReviewedRate>,provider:Provider,id:string):Rate|undefined{
 const row=table.get(provider+"/"+id);
 if(row)return {input:row.input,output:row.output};
}
export function ceiling(provider:Provider,id:string,config:string|undefined,now=Date.now()){
 return rateFor(priceTable(config,now),provider,id);
}
export function priceCoverage(permitted:Provider[],config:string|undefined,now=Date.now()){
 const table=priceTable(config,now);
 let count=0,firstExpiry=Infinity;
 const covered=new Set<string>();
 for(const [key,row] of table){
  const provider=key.split("/")[0];
  if(!isProvider(provider)||!permitted.includes(provider))continue;
  count++;
  covered.add(provider);
  firstExpiry=Math.min(firstExpiry,row.expiresAt);
 }
 return {count,missing:permitted.filter(p=>!covered.has(p)),firstExpiry:count?new Date(firstExpiry).toISOString():null};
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
