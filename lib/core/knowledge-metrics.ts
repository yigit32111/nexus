/** Request-local, content-free retrieval diagnostics. No additional provider or DB calls. */
export const knowledgeReasons=["consent_off","disabled","missing_key","no_documents","document_read","empty_query","aborted","catalog_unavailable","index_read","quota","embedding_provider","embedding_rate_limit","embedding_cost","embedding_invalid","embedding_model","embedding_shape","embedding_dimensions","embedding_values","index_write","vector_query","no_matches","timeout","unavailable"] as const;
import type {LimitSource} from "./embedding-rate-limit.ts";
export type KnowledgeReason=typeof knowledgeReasons[number];
export type KnowledgeMetrics={
 mode:"none"|"lexical"|"vector"|"hybrid";
 vectorStatus:"not_requested"|"disabled"|"fallback"|"no_matches"|"used";
 reason?:KnowledgeReason;indexIssue?:KnowledgeReason;embeddingRetryAfter?:number;embeddingLimitSource?:LimitSource;
 scanned:number;selected:number;lexicalMatches?:number;vectorMatches?:number;selectedVectors?:number;
 indexedBefore?:number;indexWritten?:number;bestSimilarity?:number;passagesScanned?:number;
 weakThreshold?:number;lexicalThreshold?:number;weakAccepted?:number;lexicalSupported?:number;
 rpcRows?:number;rejectedScope?:number;rejectedVersion?:number;rejectedInvalid?:number;rejectedLowScore?:number;rawBestSimilarity?:number;vectorThreshold?:number;
 queryEmbeddingDimensions?:number;documentEmbeddingDimensions?:number;embeddingTruncated?:boolean;
 lexicalMs?:number;catalogMs?:number;indexReadMs?:number;embeddingMs?:number;vectorQueryMs?:number;indexWriteMs?:number;totalMs?:number;
};
export const elapsed=(start:number)=>Math.max(0,Math.round(performance.now()-start));
export function newKnowledgeMetrics(scanned:number):KnowledgeMetrics{
 return {mode:"none",vectorStatus:"not_requested",scanned:Math.min(120,Math.max(0,Math.trunc(scanned))),selected:0};
}
export function noteLexical(m:KnowledgeMetrics,ranked:readonly unknown[],ms:number){
 m.lexicalMs=ms;m.lexicalMatches=ranked.length;m.selected=ranked.length;m.mode=ranked.length?"lexical":"none";
}
type Passage={docId?:string;fileName:string;content:string};
export function noteSelected(m:KnowledgeMetrics,selected:readonly Passage[],lexical:readonly Passage[],semantic:readonly Passage[]){
 const key=(p:Passage)=>JSON.stringify([p.docId??null,p.fileName,p.content]);
 const l=new Set(lexical.map(key)),v=new Set(semantic.map(key));
 const lexicalCount=selected.filter(p=>l.has(key(p))).length;
 const vectorCount=selected.filter(p=>v.has(key(p))).length;
 m.selected=selected.length;m.selectedVectors=vectorCount;
 m.mode=vectorCount?(lexicalCount?"hybrid":"vector"):lexicalCount?"lexical":"none";
 m.vectorStatus=vectorCount?"used":"no_matches";
 if(!vectorCount)m.reason="no_matches";else delete m.reason;
}
export function sanitizeKnowledgeMetrics(raw:unknown):KnowledgeMetrics|undefined{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return undefined;
 const v=raw as Record<string,unknown>;
 if(typeof v.mode!=="string"||typeof v.vectorStatus!=="string"||!["none","lexical","vector","hybrid"].includes(v.mode)||!["not_requested","disabled","fallback","no_matches","used"].includes(v.vectorStatus))return undefined;
 const bounded=(value:unknown,max:number)=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0&&value<=max?value:undefined;
 const scanned=bounded(v.scanned,120),selected=bounded(v.selected,6);
 if(scanned===undefined||selected===undefined)return undefined;
 const m:KnowledgeMetrics={mode:v.mode as KnowledgeMetrics["mode"],vectorStatus:v.vectorStatus as KnowledgeMetrics["vectorStatus"],scanned,selected};
 for(const k of ["reason","indexIssue"] as const)if(knowledgeReasons.includes(v[k] as KnowledgeReason))m[k]=v[k] as KnowledgeReason;
 const retry=bounded(v.embeddingRetryAfter,86400);if(retry!==undefined&&retry>0)m.embeddingRetryAfter=retry;
 const sources=["unknown","openrouter_free_tier_per_minute","openrouter_free_tier_per_day","upstream_provider_shared_pool","openrouter_key_limit","openrouter_credits"];
 if(typeof v.embeddingLimitSource==="string"&&sources.includes(v.embeddingLimitSource))m.embeddingLimitSource=v.embeddingLimitSource as LimitSource;
 const passagesScanned=bounded(v.passagesScanned,120);if(passagesScanned!==undefined)m.passagesScanned=passagesScanned;
 const indexedScope=passagesScanned??scanned;
 for(const k of ["lexicalMatches","vectorMatches","selectedVectors","indexedBefore","indexWritten"] as const){
  const cap=k==="selectedVectors"?selected:k==="lexicalMatches"?Math.min(scanned,6):k==="vectorMatches"?Math.min(indexedScope,12):k==="indexWritten"?Math.min(indexedScope,8):indexedScope;
  const n=bounded(v[k],cap);if(n!==undefined)m[k]=n;
 }
 for(const k of ["lexicalMs","catalogMs","indexReadMs","embeddingMs","vectorQueryMs","indexWriteMs","totalMs"] as const){const n=bounded(v[k],600000);if(n!==undefined)m[k]=n;}
 if(typeof v.bestSimilarity==="number"&&Number.isFinite(v.bestSimilarity)&&v.bestSimilarity>=(v.weakThreshold===0.22?0.22:0.45)&&v.bestSimilarity<=1.00001&&m.vectorMatches)m.bestSimilarity=Math.min(1,v.bestSimilarity);
 for(const k of ["queryEmbeddingDimensions","documentEmbeddingDimensions"] as const){const n=bounded(v[k],4096);if(n!==undefined)m[k]=n;}
 if(v.embeddingTruncated===true&&(m.queryEmbeddingDimensions===2048||m.documentEmbeddingDimensions===2048))m.embeddingTruncated=true;
 const rpcRows=bounded(v.rpcRows,12);
 if(rpcRows!==undefined){
  m.rpcRows=rpcRows;
  const reasons=["rejectedScope","rejectedVersion","rejectedInvalid","rejectedLowScore"] as const;
  const counts=reasons.map(k=>bounded(v[k],rpcRows));
  if(counts.every(n=>n!==undefined)&&counts.reduce<number>((sum,n)=>sum+(n??0),0)+(m.vectorMatches??0)===rpcRows){
   reasons.forEach((k,i)=>{m[k]=counts[i];});
   if((m.vectorMatches??0)+(m.rejectedLowScore??0)>0&&typeof v.rawBestSimilarity==="number"&&Number.isFinite(v.rawBestSimilarity)&&v.rawBestSimilarity>=-1&&v.rawBestSimilarity<=1)m.rawBestSimilarity=v.rawBestSimilarity;
  }
  if(v.vectorThreshold===0.45)m.vectorThreshold=v.vectorThreshold;
  if(v.weakThreshold===0.22&&v.lexicalThreshold===0.30){
   m.weakThreshold=0.22;m.lexicalThreshold=0.30;
   const weak=bounded(v.weakAccepted,1),supported=bounded(v.lexicalSupported,m.vectorMatches??0);
   if(weak!==undefined&&supported!==undefined&&weak+supported<=(m.vectorMatches??0)){m.weakAccepted=weak;m.lexicalSupported=supported;}
  }
 }
 // Reject contradictory modes instead of displaying false evidence of vector usage.
 if((m.mode==="vector"||m.mode==="hybrid")&&(m.vectorStatus!=="used"||!m.selectedVectors||!m.vectorMatches||m.selectedVectors>m.vectorMatches))return undefined;
 if(m.vectorStatus==="used"&&m.mode!=="vector"&&m.mode!=="hybrid")return undefined;
 if((m.mode==="none"&&m.selected!==0)||(m.mode!=="none"&&m.selected===0))return undefined;
 return m;
}
