import {openRouterGenerationId} from "../chat/provider-generation-id.ts";
import {knownMicroUsd} from "../core/credit-settlement.ts";
import type {VerifiedGenerationCost} from "../chat/provider-cost-verification.ts";

export const MAX_RECONCILIATION_PREVIEW=5;
export const RECONCILIATION_MIN_AGE_MS=24*60*60*1000;
type Usage={operationId:string;userId:string;model:string;provider:string;feature:string;costMicrousd:unknown};
type Link={operationId:string;generationId:string};
export type WalletReconciliationCandidate={
 operationId:string;userId:string;model:string;createdAt:string;actual:unknown;
 usage:Usage|null;link:Link|null;
};
type Lookup=(id:string,model:string,signal:AbortSignal)=>Promise<VerifiedGenerationCost>;
const uuid=(value:unknown):value is string=>typeof value==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const modelId=(value:unknown):value is string=>typeof value==="string"&&value.length<=180&&/^[a-z0-9._-]+\/[a-z0-9._:-]+$/i.test(value);
const groupKey=(value:unknown)=>typeof value==="string"?value.toLowerCase():"";
const increment=(counts:Map<string,number>,key:string)=>counts.set(key,(counts.get(key)??0)+1);
export type ReconciliationPreviewReport={
 mode:"preview";examined:number;verified:number;unlinked:number;conflict:number;ineligible:number;unverified:number;deferred:number;
};
/** Trusted server-side wallet rows only. No settlement callback, DB writes,
 * raw identifiers, per-account amounts or externally supplied provider URLs.
 * A verified cost is evidence, not authorization to mutate a reservation.
 * The adapter must obtain the usage and link by exact operation identity.
 */
export async function previewWalletReconciliation(rows:readonly WalletReconciliationCandidate[],lookup:Lookup,options:{now?:number;signal?:AbortSignal}={}):Promise<ReconciliationPreviewReport>{
 const report:ReconciliationPreviewReport={mode:"preview",examined:0,verified:0,unlinked:0,conflict:0,ineligible:0,unverified:0,deferred:0};
 if(!Array.isArray(rows)||rows.length>MAX_RECONCILIATION_PREVIEW)throw Error("reconciliation_batch_limit");
 const now=options.now??Date.now();
 if(!Number.isFinite(now))throw Error("reconciliation_invalid_clock");
 const deadline=AbortSignal.timeout(15000);
 const signal=options.signal?AbortSignal.any([options.signal,deadline]):deadline;
 const operationCounts=new Map<string,number>(),generationCounts=new Map<string,number>();
 for(const row of rows){
  if(row&&uuid(row.operationId))increment(operationCounts,groupKey(row.operationId));
  const gen=openRouterGenerationId(row?.link?.generationId);
  if(gen)increment(generationCounts,gen);
 }
 for(const row of rows){
  if(signal.aborted){report.deferred++;continue;}
  report.examined++;
  const age=typeof row?.createdAt==="string"?now-Date.parse(row.createdAt):NaN;
  if(!row||!uuid(row.operationId)||!uuid(row.userId)||!modelId(row.model)||row.actual!==null||!Number.isFinite(age)||age<RECONCILIATION_MIN_AGE_MS){
   report.ineligible++;continue;
  }
  if(operationCounts.get(groupKey(row.operationId))!==1){report.conflict++;continue;}
  const {usage,link}=row;
  if(!usage||!link){report.unlinked++;continue;}
  const generationId=openRouterGenerationId(link.generationId);
  if(!generationId||generationCounts.get(generationId)!==1||usage.operationId!==row.operationId||link.operationId!==row.operationId||
     usage.userId!==row.userId||usage.model!==row.model||usage.provider!=="OPENROUTER"||
     !["chat","rag","live"].includes(usage.feature)||
     (usage.costMicrousd!==null&&!knownMicroUsd(usage.costMicrousd))){
   report.conflict++;continue;
  }
  try{
   const evidence=await lookup(generationId,row.model,signal);
   if(signal.aborted){report.unverified++;continue;}
   if(!evidence.verified||!knownMicroUsd(evidence.costMicrousd)){report.unverified++;continue;}
   if(usage.costMicrousd!==null&&usage.costMicrousd!==evidence.costMicrousd){report.conflict++;continue;}
   report.verified++;
  }catch{report.unverified++;}
 }
 return report;
}
