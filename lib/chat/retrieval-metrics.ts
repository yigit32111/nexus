import {timingSummary} from "../core/timing-summary.ts";

type Observation={
 kind:"memory"|"embedding"|"research"|"provider"|"native"|"citation";ms:number;
 failed?:boolean;hit?:boolean;queries?:number;candidates?:number;selected?:number;
 reportedMicroUsd?:number|null;estimatedMicroUsd?:number|null;tokens?:number;credits?:number;
 duplicates?:number;bytes?:number;stale?:number;conflicts?:number;
};
// Route bundles can have separate module instances within one Node worker.
const worker=globalThis as typeof globalThis & {nexusRetrieval?:Observation[]};
const samples=worker.nexusRetrieval??=[];
export function observeRetrieval(sample:Observation){
 samples.push(sample);
 if(samples.length>512)samples.shift();
}
export function embeddingEstimate(tokens:number|undefined,rate:string|undefined){
 if(!tokens||!Number.isSafeInteger(tokens)||tokens<0||tokens>1000000||!rate||!/^[1-9]\d{0,8}$/.test(rate))return null;
 return tokens*Number(rate)/1000000;
}
export function retrievalSummary(){
 return (["memory","embedding","research","provider","native","citation"] as const).map(kind=>{
  const rows=samples.filter(r=>r.kind===kind);
  const lookups=rows.filter(r=>r.hit!==undefined);
  const sum=(key:"queries"|"candidates"|"selected"|"bytes"|"duplicates"|"conflicts"|"stale")=>rows.reduce((v,row)=>v+(row[key]??0),0);
  const priced=rows.filter(r=>typeof r.estimatedMicroUsd==="number"&&Number.isFinite(r.estimatedMicroUsd));
  const reported=rows.filter(r=>typeof r.reportedMicroUsd==="number"&&Number.isFinite(r.reportedMicroUsd));
  const credits=rows.filter(r=>r.credits!==undefined);
  const tokens=rows.filter(r=>r.tokens!==undefined);
  const errors=rows.filter(r=>r.failed).length,hits=lookups.filter(r=>r.hit).length;
  return {kind,reportedMicroUsd:reported.length?reported.reduce((sum,r)=>sum+Number(r.reportedMicroUsd),0):null,
   reported:reported.length,estimatedMicroUsd:priced.length?priced.reduce((sum,r)=>sum+Number(r.estimatedMicroUsd),0):null,
   priced:priced.length,attempts:rows.filter(r=>r.estimatedMicroUsd!==undefined).length,
   credits:credits.length?credits.reduce((sum,r)=>sum+Number(r.credits),0):null,
   tokens:tokens.length?tokens.reduce((sum,r)=>sum+Number(r.tokens),0):null,
   hitRate:lookups.length?hits/lookups.length:null,errorRate:rows.length?errors/rows.length:null,
   latency:timingSummary(rows.map(r=>r.ms)),errors,
   hits,lookups:lookups.length,queries:sum("queries"),candidates:sum("candidates"),
   selected:sum("selected"),bytes:sum("bytes"),duplicates:sum("duplicates"),conflicts:sum("conflicts"),stale:sum("stale")};
 });
}
