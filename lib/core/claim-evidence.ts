import {validPublicationDay} from "./news-freshness.ts";
import {foldIntent} from "./local-intent.ts";
import type {WebSource} from "./web-source.ts";

const months=new Map<string,number>();
["ocak january jan","subat february feb","mart march mar","nisan april apr","mayis may","haziran june jun",
 "temmuz july jul","agustos august aug","eylul september sept sep","ekim october oct","kasim november nov","aralik december dec"]
 .forEach((v,i)=>v.split(" ").forEach(s=>months.set(s,i+1)));
const named=/\b(?:(\d{1,2})\s+([a-z]{3,10})\.?|([a-z]{3,10})\.?\s+(\d{1,2}),?)\s+((?:19|20)\d{2})\b/gu;
const numeric=/\b(?:(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})\.(\d{1,2})\.(\d{4}))\b/gu;
export function evidenceDates(value:string){
 const text=foldIntent(value).replace(/[*_]/g,"");
 const out=new Set<string>();
 const add=(y:string,m:string,d:string)=>out.add(y+"-"+m.padStart(2,"0")+"-"+d.padStart(2,"0"));
 for(const v of text.matchAll(named)){
  const month=months.get(v[2]||v[3]);
  if(month)add(v[5],String(month),v[1]||v[4]);
 }
 for(const v of text.matchAll(numeric))add(v[1]||v[6],v[2]||v[5],v[3]||v[4]);
 return out;
}
const amounts=/\b(\d{1,9}(?:[.,]\d+)?)\s*(hektar|ha|km|kilometre|kg|kilogram|milyon|million|milyar|billion)\b/gu;
function measures(text:string){
 const aliases:Record<string,string>={hektar:"ha",kilometre:"km",kilogram:"kg",milyon:"million",milyar:"billion"};
 const values=new Set<string>();
 for(const [,number,unit] of foldIntent(text).replace(/\*/gu,"").matchAll(amounts)){
  // Do not guess whether a single separator denotes thousands or decimals.
  if(/^\d{1,3}[.,]\d{3}$/u.test(number))continue;
  values.add(Number(number.replace(",","."))+":"+(aliases[unit]??unit));
 }
 return values;
}
/** Publication dates and tracking URLs are not evidence for an event date.
 * Do not combine a day from one source and a year from another. */
export function indexEvidence(rows:readonly WebSource[]){
 return rows.map(r=>{
  const body=r.title+" "+(r.excerpt??"");
  return {dates:evidenceDates(body),measures:measures(body)};
 });
}
export function unsupportedClaim(clause:string,ids:readonly number[],index:ReturnType<typeof indexEvidence>){
 for(const date of evidenceDates(clause))if(!validPublicationDay(date)||!ids.some(i=>index[i]?.dates.has(date)))return true;
 for(const amount of measures(clause))if(!ids.some(i=>index[i]?.measures.has(amount)))return true;
 return false;
}
