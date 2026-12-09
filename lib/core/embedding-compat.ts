/** Fixed-model embedding compatibility. Never accept another model or nonzero/unknown cost. */
export const EMBEDDING_MODEL="nvidia/nemotron-3.5-embed-1b:free";
export const EMBEDDING_DIMENSIONS=1024;
export type EmbeddingFailure="embedding_cost"|"embedding_model"|"embedding_shape"|"embedding_dimensions"|"embedding_values";
type Result={ok:true;vectors:number[][];dimensions:number;truncated:boolean}|{ok:false;reason:EmbeddingFailure;dimensions?:number};
export function parsePersistentEmbeddings(payload:unknown,count:number):Result{
 if(!payload||typeof payload!=="object"||Array.isArray(payload))return {ok:false,reason:"embedding_shape"};
 const p=payload as {model?:unknown;usage?:{cost?:unknown};data?:unknown};
 // The request pins the free endpoint and zero max_price. Require explicit numeric zero in the response too.
 if(p.usage?.cost!==0)return {ok:false,reason:"embedding_cost"};
 // Accept only the pinned model or its exact unqualified identity; no other versions/providers.
 if(p.model!==EMBEDDING_MODEL&&p.model!=="nvidia/nemotron-3.5-embed-1b")return {ok:false,reason:"embedding_model"};
 if(!Number.isSafeInteger(count)||count<1||count>8||!Array.isArray(p.data)||p.data.length!==count)return {ok:false,reason:"embedding_shape"};
 const result:number[][]=Array.from({length:count},()=>[]);
 let dimensions:number|undefined;
 for(const row of p.data){
  if(!row||typeof row!=="object"||!Number.isInteger(row.index)||row.index<0||row.index>=count||result[row.index].length||!Array.isArray(row.embedding))return {ok:false,reason:"embedding_shape"};
  const v:unknown[]=row.embedding;
  if(v.length!==EMBEDDING_DIMENSIONS&&v.length!==2048)return {ok:false,reason:"embedding_dimensions",dimensions:v.length<=4096?v.length:undefined};
  if(dimensions!==undefined&&dimensions!==v.length)return {ok:false,reason:"embedding_dimensions"};
  dimensions=v.length;
  if(!v.every((n):n is number=>typeof n==="number"&&Number.isFinite(n)&&Math.abs(n)<=100))return {ok:false,reason:"embedding_values",dimensions};
  // Nemotron 3.5 is truncatable. Preserve the same 1024-coordinate space for query and document;
  // cosine distance is scale invariant, so no normalization is required.
  const prefix=v.slice(0,EMBEDDING_DIMENSIONS) as number[];
  if(!prefix.some(n=>n!==0)||!prefix.some(n=>Math.fround(n)!==0))return {ok:false,reason:"embedding_values",dimensions};
  result[row.index]=prefix;
 }
 return {ok:true,vectors:result,dimensions:dimensions!,truncated:dimensions===2048};
}
