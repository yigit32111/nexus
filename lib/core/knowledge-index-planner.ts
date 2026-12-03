import {orderMissing,type Passage} from "./passage-retrieval.ts";
export const INDEX_BATCH_MAX=8;
export const INDEX_BATCH_BYTES=8192;
export type IndexBatchPlan={batch:Passage[];scanned:number;indexedBefore:number;remainingBefore:number;remainingAfterSuccess:number;inputBytes:number};
/** Scope is constructed from authorized documents. Unknown status hashes never count as indexed. */
export function planIndexBatch(query:string,scope:readonly Passage[],statusRows:readonly unknown[]):IndexBatchPlan{
 const unique=new Map<string,Passage>();
 for(const p of scope.slice(0,120))if(!unique.has(p.hash))unique.set(p.hash,p);
 const passages=[...unique.values()];
 const indexed=new Set<string>();
 for(const row of statusRows.slice(0,240)){
  if(!row||typeof row!=="object")continue;
  const hash=(row as Record<string,unknown>).content_hash;
  if(typeof hash==="string"&&unique.has(hash))indexed.add(hash);
 }
 const remainingBefore=passages.length-indexed.size;
 const batch:Passage[]=[];
 let inputBytes=2;
 for(const p of orderMissing(query,passages,indexed)){
  if(batch.length>=INDEX_BATCH_MAX)break;
  const bytes=new TextEncoder().encode(JSON.stringify(p.content)).byteLength+(batch.length?1:0);
  if(inputBytes+bytes>INDEX_BATCH_BYTES)continue;
  batch.push(p);inputBytes+=bytes;
 }
 return {batch,scanned:passages.length,indexedBefore:indexed.size,remainingBefore,remainingAfterSuccess:remainingBefore-batch.length,inputBytes};
}
