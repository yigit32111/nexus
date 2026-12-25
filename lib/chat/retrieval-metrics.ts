import {timingSummary} from "../core/timing-summary.ts";

type Observation={
 kind:"memory"|"research"|"provider"|"citation";ms:number;
 failed?:boolean;hit?:boolean;queries?:number;candidates?:number;selected?:number;
 duplicates?:number;bytes?:number;stale?:number;conflicts?:number;
};
// Route bundles can have separate module instances within one Node worker.
const worker=globalThis as typeof globalThis & {nexusRetrieval?:Observation[]};
const samples=worker.nexusRetrieval??=[];
export function observeRetrieval(sample:Observation){
 samples.push(sample);
 if(samples.length>512)samples.shift();
}
export function retrievalSummary(){
 return (["memory","research","provider","citation"] as const).map(kind=>{
  const rows=samples.filter(r=>r.kind===kind);
  const lookups=rows.filter(r=>r.hit!==undefined);
  const sum=(key:"queries"|"candidates"|"selected"|"bytes"|"duplicates"|"conflicts"|"stale")=>rows.reduce((v,row)=>v+(row[key]??0),0);
  return {kind,latency:timingSummary(rows.map(r=>r.ms)),errors:rows.filter(r=>r.failed).length,
   hits:lookups.filter(r=>r.hit).length,lookups:lookups.length,queries:sum("queries"),candidates:sum("candidates"),
   selected:sum("selected"),bytes:sum("bytes"),duplicates:sum("duplicates"),conflicts:sum("conflicts"),stale:sum("stale")};
 });
}
