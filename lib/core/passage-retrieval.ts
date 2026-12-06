import {createHash} from "node:crypto";
import {requestedKnowledgeIdentifiers,matchesKnowledgeIdentifier} from "./knowledge-identifiers.ts";
import {rankKnowledge} from "./knowledge-ranker.ts";
import {VECTOR_THRESHOLD,type VectorDiagnostics} from "./vector-filter.ts";
export const PASSAGE_PROFILE="v4:nemotron-3.5-embed-1b:1024:search-query-document:sentence-v1";
export const MAX_PASSAGES=120;
export const WEAK_THRESHOLD=0.22,LEXICAL_THRESHOLD=0.30,WEAK_MARGIN=0.04;
type Doc={id:string;fileName:string;content:string};
export type Passage={id:string;fileName:string;content:string;context:string;index:number;hash:string};
const sha=(s:string)=>createHash("sha256").update(s).digest("hex");
const MAX_CHARS=500;
/** Keep sentences/lines intact where possible; split long units with bounded overlap. */
export function splitPassages(content:string){
 const source=content.slice(0,12000);
 const ranges:Array<{start:number;end:number}>=[];
 let start=0;
 for(let i=0;i<source.length;i++){
  const atEnd=i===source.length-1;
  const boundary=source[i]==="\n"||(/[.!?]/u.test(source[i])&&(atEnd||/\s/u.test(source[i+1])));
  if(!atEnd&&!boundary)continue;
  const end=i+1;
  if(source.slice(start,end).trim()){
   if(end-start<=MAX_CHARS)ranges.push({start,end});
   else for(let p=start;p<end;p+=400){const e=Math.min(p+MAX_CHARS,end);ranges.push({start:p,end:e});if(e===end)break;}
  }
  start=end;
 }
 return ranges.slice(0,120).map(({start,end})=>({content:source.slice(start,end).trim(),context:source.length<=1500?source:source.slice(Math.max(0,start-300),Math.min(source.length,end+500)).trim()})).filter(p=>p.content);
}
/** Round-robin scope so a long document cannot consume every candidate slot. */
export function passageScope(docs:readonly Doc[]){
 const groups=docs.slice(0,120).map(doc=>({doc,passages:splitPassages(doc.content),digest:undefined as string|undefined}));
 const result:Passage[]=[];
 for(let i=0;result.length<MAX_PASSAGES&&groups.some(g=>g.passages.length>i);i++){
  for(const group of groups){
   const p=group.passages[i];
   if(p){
    // Preserve the full-document hash and index identity, but only hash selected passages.
    const digest=group.digest??=sha(group.doc.content);
    result.push({id:group.doc.id,fileName:group.doc.fileName,...p,index:i,hash:sha(JSON.stringify([PASSAGE_PROFILE,group.doc.id,digest,i,p.content]))});
   }
   if(result.length===MAX_PASSAGES)break;
  }
 }
 return result;
}
/** Prioritize relevant missing passages but reserve capacity for passages without lexical hits. */
export function orderMissing(query:string,passages:readonly Passage[],indexed:ReadonlySet<string>){
 const missing=passages.filter(p=>!indexed.has(p.hash));
 const lexical=missing.map((p,i)=>({p,i,score:rankKnowledge(query,[{fileName:p.fileName,content:p.content}],1)[0]?.score??0})).sort((a,b)=>b.score-a.score||a.i-b.i);
 const priority=lexical.filter(x=>x.score>0).slice(0,4).map(x=>x.p);
 const chosen=new Set(priority.map(p=>p.hash));
 return [...priority,...missing.filter(p=>!chosen.has(p.hash))].slice(0,8);
}
/** Weak semantic matches are bounded to one best passage and require a clear lead over competing documents.
 * These provisional thresholds are based on initial observations, not a universal accuracy claim.
 */
export function rankPassageHits(query:string,rows:unknown[],scope:readonly Passage[]){
 const byKey=new Map(scope.map(p=>[p.hash,p])),ids=new Set(scope.map(p=>p.id));
 const diagnostics:VectorDiagnostics&{weakThreshold:number;lexicalThreshold:number;weakAccepted:number;lexicalSupported:number}={rpcRows:rows.length,rejectedScope:0,rejectedVersion:0,rejectedInvalid:0,rejectedLowScore:0,vectorThreshold:VECTOR_THRESHOLD,weakThreshold:WEAK_THRESHOLD,lexicalThreshold:LEXICAL_THRESHOLD,weakAccepted:0,lexicalSupported:0};
 const candidates:Array<{doc:Passage;similarity:number}>=[];
 const seen=new Set<string>();
 const identifiers=requestedKnowledgeIdentifiers(query);
 let rejectedIdentifier=0;
 for(const raw of rows){
  if(!raw||typeof raw!=="object"||Array.isArray(raw)){diagnostics.rejectedInvalid++;continue;}
  const h=raw as Record<string,unknown>;
  if(typeof h.doc_id!=="string"||typeof h.content_hash!=="string"){diagnostics.rejectedInvalid++;continue;}
  if(!ids.has(h.doc_id)){diagnostics.rejectedScope++;continue;}
  const p=byKey.get(h.content_hash);
  if(!p||p.id!==h.doc_id){diagnostics.rejectedVersion++;continue;}
  if(seen.has(p.hash)||typeof h.similarity!=="number"||!Number.isFinite(h.similarity)||h.similarity< -1.00001||h.similarity>1.00001){diagnostics.rejectedInvalid++;continue;}
  seen.add(p.hash);
  const similarity=Math.max(-1,Math.min(1,h.similarity));
  diagnostics.rawBestSimilarity=Math.max(diagnostics.rawBestSimilarity??-1,similarity);
  // Returned context must actually contain the requested identifier; high cosine similarity is insufficient.
  if(!matchesKnowledgeIdentifier(identifiers,p.context)){rejectedIdentifier++;continue;}
  candidates.push({doc:p,similarity});
 }
 candidates.sort((a,b)=>b.similarity-a.similarity);
 const best=candidates[0];
 const competitor=best?candidates.find(c=>c.doc.id!==best.doc.id):undefined;
 const clearLead=!!best&&(!competitor||best.similarity-competitor.similarity>=WEAK_MARGIN);
 const accepted=candidates.filter(c=>{
  if(c.similarity>=VECTOR_THRESHOLD)return true;
  const lexical=rankKnowledge(query,[{fileName:c.doc.fileName,content:c.doc.content}],1).length>0;
  if(c.similarity>=LEXICAL_THRESHOLD&&lexical){diagnostics.lexicalSupported++;return true;}
  if(c===best&&c.similarity>=WEAK_THRESHOLD&&clearLead){diagnostics.weakAccepted++;return true;}
  return false;
 });
 diagnostics.rejectedLowScore=rejectedIdentifier+candidates.length-accepted.length;
 return {accepted,diagnostics};
}
