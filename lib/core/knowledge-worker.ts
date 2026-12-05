import {createHash} from "node:crypto";
import {PASSAGE_PROFILE,passageScope,type Passage} from "./passage-retrieval.ts";
import {planIndexBatch} from "./knowledge-index-planner.ts";
import {parsePersistentEmbeddings} from "./embedding-compat.ts";

type Claim={userId:string;gemId:string;docId:string;sourceHash:string;token:string};
type Doc={id:string;userId:string;gemId:string;fileName:string;content:string};
type Ops={
 consent:(claim:Claim,signal:AbortSignal)=>Promise<boolean>;
 load:(claim:Claim,signal:AbortSignal)=>Promise<Doc|null>;
 status:(claim:Claim,hashes:string[],signal:AbortSignal)=>Promise<unknown[]>;
 reserve:(claim:Claim,signal:AbortSignal)=>Promise<boolean>;
 embed:(texts:string[],signal:AbortSignal)=>Promise<unknown>;
 write:(claim:Claim,batch:Passage[],vectors:number[][],signal:AbortSignal)=>Promise<boolean>;
 finish:(claim:Claim,completed:boolean)=>Promise<boolean>;
};
export const MAX_WORKER_BATCHES=15;
/** The document identifier is checked separately by the claim and primary key. */
export function knowledgeSourceHash(doc:Pick<Doc,"id"|"content">){
 return createHash("sha256").update(PASSAGE_PROFILE+"\n"+doc.content,"utf8").digest("hex");
}
function validDoc(doc:Doc|null,claim:Claim):doc is Doc{
 return !!doc&&doc.id===claim.docId&&doc.userId===claim.userId&&doc.gemId===claim.gemId&&typeof doc.content==="string"&&doc.content.length<=12000&&knowledgeSourceHash(doc)===claim.sourceHash;
}
/** One claimed job, bounded, never repeats an ambiguous external operation.
 * Adapter must enforce free-only catalog/rate/quota and atomic version-checked writes.
 * The finish adapter must use a separate short deadline and verify the claim token.
 * The explicit request-bound Gem index route supplies the gated adapter; no background scheduler.
 */
export async function runClaimedKnowledgeJob(claim:Claim,ops:Ops,signal:AbortSignal){
 let batches=0,completed=false,reason="unavailable";
 const active=async()=>{
  if(signal.aborted||!await ops.consent(claim,signal)||signal.aborted)return null;
  const doc=await ops.load(claim,signal);
  return !signal.aborted&&validDoc(doc,claim)?doc:null;
 };
 try{
  const doc=await active();
  if(!doc){reason="scope_or_consent";throw Error(reason);}
  const scope=passageScope([{id:doc.id,fileName:doc.fileName,content:doc.content}]);
  // A full scope may be truncated; do not claim that an entire oversized source is indexed.
  if(!scope.length||scope.length>=120){reason="unsupported_scope";throw Error(reason);}
  const hashes=scope.map(p=>p.hash);
  const scoped=new Set(hashes);
  const confirmedHashes=(rows:unknown[])=>new Set(rows.flatMap(r=>r&&typeof r==="object"&&typeof (r as Record<string,unknown>).content_hash==="string"&&scoped.has((r as {content_hash:string}).content_hash)?[(r as {content_hash:string}).content_hash]:[]));
  let rows=await ops.status(claim,hashes,signal);
  for(let i=0;i<=MAX_WORKER_BATCHES;i++){
   if(!Array.isArray(rows)||signal.aborted){reason="index_unavailable";break;}
   const previous=confirmedHashes(rows);
   const plan=planIndexBatch("",scope,rows);
   if(!plan.remainingBefore){
    if(await active()){completed=true;reason="completed";}else reason="scope_or_consent";
    break;
   }
   if(i===MAX_WORKER_BATCHES||!plan.batch.length){reason="batch_limit";break;}
   if(!await active()){reason="scope_or_consent";break;}
   if(!await ops.reserve(claim,signal)||signal.aborted){reason="quota_or_abort";break;}
   // Reservation does not grant consent to send a document whose version changed.
   if(!await active()){reason="scope_or_consent";break;}
   const parsed=parsePersistentEmbeddings(await ops.embed(plan.batch.map(p=>p.content),signal),plan.batch.length);
   if(!parsed.ok){reason=parsed.reason;break;}
   if(!await active()){reason="scope_or_consent";break;}
   if(!await ops.write(claim,plan.batch,parsed.vectors,signal)){reason="write_unconfirmed";break;}
   batches++;
   rows=await ops.status(claim,hashes,signal);
   if(!Array.isArray(rows)){reason="index_unavailable";break;}
   const confirmed=confirmedHashes(rows);
   if(![...previous].every(hash=>confirmed.has(hash))||!plan.batch.every(p=>confirmed.has(p.hash))||planIndexBatch("",scope,rows).indexedBefore<=plan.indexedBefore){reason="write_unconfirmed";break;}
  }
 }catch{/* Unknown outcome must not be retried. */}
 let settled=false;
 try{settled=await ops.finish(claim,completed);}catch{/* Unresolved claim requires explicit review. */}
 return {completed:completed&&settled,settled,batches,reason:settled?reason:"settlement_unconfirmed"};
}
