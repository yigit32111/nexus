/** Diagnose only the authenticated document scope; never expose foreign-row identifiers or scores. */
export const VECTOR_THRESHOLD=0.45;
type Scope={id:string;hash:string};
export type VectorDiagnostics={
 rpcRows:number;rejectedScope:number;rejectedVersion:number;rejectedInvalid:number;rejectedLowScore:number;rawBestSimilarity?:number;vectorThreshold:number;
};
export function filterVectorHits<T extends Scope>(rows:unknown[],scope:readonly T[]){
 const allowed=new Map(scope.map(d=>[d.id,d]));
 const diagnostics:VectorDiagnostics={rpcRows:rows.length,rejectedScope:0,rejectedVersion:0,rejectedInvalid:0,rejectedLowScore:0,vectorThreshold:VECTOR_THRESHOLD};
 const accepted:Array<{doc:T;similarity:number}>=[];
 for(const raw of rows){
  if(!raw||typeof raw!=="object"||Array.isArray(raw)){diagnostics.rejectedInvalid++;continue;}
  const h=raw as Record<string,unknown>;
  if(typeof h.doc_id!=="string"||typeof h.content_hash!=="string"){diagnostics.rejectedInvalid++;continue;}
  const d=allowed.get(h.doc_id);
  if(!d){diagnostics.rejectedScope++;continue;}
  if(d.hash!==h.content_hash){diagnostics.rejectedVersion++;continue;}
  if(typeof h.similarity!=="number"||!Number.isFinite(h.similarity)||h.similarity< -1.00001||h.similarity>1.00001){diagnostics.rejectedInvalid++;continue;}
  const similarity=Math.max(-1,Math.min(1,h.similarity));
  diagnostics.rawBestSimilarity=Math.max(diagnostics.rawBestSimilarity??-1,similarity);
  if(similarity<VECTOR_THRESHOLD){diagnostics.rejectedLowScore++;continue;}
  accepted.push({doc:d,similarity});
 }
 return {accepted,diagnostics};
}
