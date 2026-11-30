import "server-only";
import {createHash} from "node:crypto";
import {createAdminClient} from "../../utils/supabase/admin";
import {rankKnowledge} from "./knowledge-ranker";
import {elapsed,noteLexical,noteSelected,type KnowledgeMetrics,type KnowledgeReason} from "./knowledge-metrics";
import {freeEmbeddingAvailable} from "./semantic-retrieval";
import {EMBEDDING_MODEL as MODEL,EMBEDDING_DIMENSIONS,parsePersistentEmbeddings} from "./embedding-compat";
import {OPENROUTER_BASE} from "./free-catalog";
import {boundedText} from "./chat-web-research";
type Doc={id:string;fileName:string;content:string};
type Hit={doc_id:string;content_hash:string;similarity:number};
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
const vector=(v:number[])=>JSON.stringify(v);
export async function persistentKnowledge(args:{userId:string;gemId:string;query:string;docs:Doc[];signal:AbortSignal;reserve:()=>Promise<boolean>;metrics:KnowledgeMetrics}){
 const {userId,gemId,query,docs,metrics}=args;
 const started=performance.now(),lexicalStart=performance.now();
 const fallback=rankKnowledge(query,docs);
 noteLexical(metrics,fallback,elapsed(lexicalStart));
 const finish=(reason:KnowledgeReason,status:KnowledgeMetrics["vectorStatus"]="fallback")=>{metrics.reason=reason;metrics.vectorStatus=status;metrics.totalMs=elapsed(started);return fallback;};
 const key=process.env.NEXUS_EMBEDDING_KEY;
 if(process.env.NEXUS_SEMANTIC_EMBEDDINGS!=="true")return finish("disabled","disabled");
 if(!key)return finish("missing_key","disabled");
 if(!query.trim())return finish("empty_query","not_requested");
 if(!docs.length)return finish("no_documents","not_requested");
 if(args.signal.aborted)return finish("aborted");
 const deadline=AbortSignal.timeout(12000);
 const signal=AbortSignal.any([args.signal,deadline]);
 let phase:KnowledgeReason="unavailable";
 async function measure<T>(field:"catalogMs"|"indexReadMs"|"embeddingMs"|"indexWriteMs"|"vectorQueryMs",fn:()=>PromiseLike<T>){const start=performance.now();try{return await fn();}finally{metrics[field]=(metrics[field]??0)+elapsed(start);}}
 try{
  const admin=createAdminClient();
  const headers={Authorization:"Bearer "+key,"Content-Type":"application/json"};
  const scope=docs.slice(0,120).map(d=>({...d,hash:hash(d.content)}));
  const [catalog,existing]=await Promise.all([
   measure("catalogMs",async()=>{const r=await fetch(OPENROUTER_BASE+"/embeddings/models",{headers,cache:"no-store",redirect:"error",signal});return r.ok&&freeEmbeddingAvailable(JSON.parse(await boundedText(r,2000000)));}).catch(()=>false),
   measure("indexReadMs",()=>admin.from("nexus_gem_vectors_v3").select("doc_id,content_hash").eq("user_id",userId).eq("gem_id",gemId).eq("model_id",MODEL).in("doc_id",scope.map(d=>d.id)).abortSignal(signal))
  ]);
  if(args.signal.aborted||deadline.aborted)return finish(args.signal.aborted?"aborted":"timeout");
  if(existing.error)return finish("index_read");
  if(!catalog)return finish("catalog_unavailable");
  const indexed=new Map((existing.data||[]).map(r=>[r.doc_id,r.content_hash]));
  metrics.indexedBefore=scope.filter(d=>indexed.get(d.id)===d.hash).length;
  const missing=scope.filter(d=>indexed.get(d.id)!==d.hash).slice(0,8);
  let embeddingFailure:KnowledgeReason="embedding_provider";
  async function embed(input:string[],input_type:"search_query"|"search_document"){
   if(signal.aborted){embeddingFailure=args.signal.aborted?"aborted":"timeout";return null;}
   if(!await args.reserve().catch(()=>false)){embeddingFailure="quota";return null;}
   embeddingFailure="embedding_provider";
   return measure("embeddingMs",async()=>{
   const r=await fetch(OPENROUTER_BASE+"/embeddings",{method:"POST",headers,signal,cache:"no-store",redirect:"error",body:JSON.stringify({model:MODEL,input,input_type,dimensions:EMBEDDING_DIMENSIONS,encoding_format:"float",provider:{allow_fallbacks:false,max_price:{prompt:0,completion:0,request:0,image:0}}})});
   if(!r.ok)return null;
   const payload=JSON.parse(await boundedText(r,1500000));
   const parsed=parsePersistentEmbeddings(payload,input.length);
   if(parsed.dimensions!==undefined){
    if(input_type==="search_query")metrics.queryEmbeddingDimensions=parsed.dimensions;
    else metrics.documentEmbeddingDimensions=parsed.dimensions;
   }
   if(!parsed.ok){embeddingFailure=parsed.reason;return null;}
   if(parsed.truncated)metrics.embeddingTruncated=true;
   return parsed.vectors;
   }).catch(()=>{embeddingFailure=args.signal.aborted?"aborted":deadline.aborted?"timeout":"embedding_provider";return null;});
  }
  // Check the query endpoint first; do not transmit any document if it fails.
  const q=await embed([query.slice(0,1024)],"search_query");
  if(!q)return finish(embeddingFailure);
  if(missing.length){
   const values=await embed(missing.map(d=>d.content.slice(0,12000)),"search_document");
   if(!values)metrics.indexIssue=embeddingFailure;
   if(values&&!signal.aborted){
    phase="index_write";
    const {error}=await measure("indexWriteMs",()=>admin.from("nexus_gem_vectors_v3").upsert(missing.map((d,i)=>({doc_id:d.id,user_id:userId,gem_id:gemId,content_hash:d.hash,model_id:MODEL,embedding:vector(values[i]),updated_at:new Date().toISOString()})),{onConflict:"doc_id,model_id"}).abortSignal(signal));
    if(error)return finish("index_write");
    metrics.indexWritten=missing.length;
   }
  }
  phase="vector_query";
  const {data,error}=await measure("vectorQueryMs",()=>admin.rpc("nexus_match_gem_vectors_v3",{p_user:userId,p_gem:gemId,p_query:vector(q[0]),p_limit:12}).abortSignal(signal));
  if(error||!Array.isArray(data))return finish(args.signal.aborted?"aborted":deadline.aborted?"timeout":"vector_query");
  // Only passages present in the authenticated read, with matching content version.
  const allowed=new Map(scope.map(d=>[d.id,d]));
  const matches=(data as Hit[]).flatMap(h=>{
   const d=allowed.get(h.doc_id);
   if(!d||d.hash!==h.content_hash||!Number.isFinite(h.similarity)||h.similarity<0.45||h.similarity>1.00001)return [];
   metrics.bestSimilarity=Math.max(metrics.bestSimilarity??0,Math.min(1,h.similarity));
   const best=rankKnowledge(query,[d],1)[0];
   return [{fileName:d.fileName,content:best?.content??d.content.slice(0,1500)}];
  });
  metrics.vectorMatches=matches.length;
  const fused=new Map<string,{fileName:string;content:string;score:number}>();
  for(const list of [fallback,matches])list.forEach((d,i)=>{const id=JSON.stringify([d.fileName,d.content]);fused.set(id,{fileName:d.fileName,content:d.content,score:(fused.get(id)?.score||0)+1/(10+i)});});
  const selected=[...fused.values()].sort((a,b)=>b.score-a.score).slice(0,4);
  noteSelected(metrics,selected,fallback,matches);
  metrics.totalMs=elapsed(started);
  return selected;
 }catch{return finish(args.signal.aborted?"aborted":deadline.aborted?"timeout":phase);}
}
