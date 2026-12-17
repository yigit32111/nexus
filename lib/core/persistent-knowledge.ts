import "server-only";
import {hybridContext} from "./hybrid-context";
import {createAdminClient} from "../../utils/supabase/admin";
import {rankKnowledge} from "./knowledge-ranker";
import {elapsed,noteLexical,noteSelected,type KnowledgeMetrics,type KnowledgeReason} from "./knowledge-metrics";
import {freeEmbeddingAvailable} from "./semantic-retrieval";
import {EMBEDDING_MODEL as MODEL,EMBEDDING_DIMENSIONS,parsePersistentEmbeddings} from "./embedding-compat";
import {OPENROUTER_BASE} from "./free-catalog";
import {boundedText} from "./chat-web-research";
import {passageScope,rankPassageHits} from "./passage-retrieval";
import {planIndexBatch} from "./knowledge-index-planner";
import {embeddingRouting,sharedEmbeddingRateGate,readEmbeddingLimit} from "./embedding-rate-limit";
type Doc={id:string;fileName:string;content:string};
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
 const limited=()=>{const limit=sharedEmbeddingRateGate.current();if(!limit)return false;metrics.embeddingRetryAfter=limit.retryAfter;metrics.embeddingLimitSource=limit.limitSource;return true;};
 if(limited())return finish("embedding_rate_limit");
 const deadline=AbortSignal.timeout(12000);
 const signal=AbortSignal.any([args.signal,deadline]);
 let phase:KnowledgeReason="unavailable";
 async function measure<T>(field:"catalogMs"|"indexReadMs"|"embeddingMs"|"indexWriteMs"|"vectorQueryMs",fn:()=>PromiseLike<T>){const start=performance.now();try{return await fn();}finally{metrics[field]=(metrics[field]??0)+elapsed(start);}}
 try{
  const admin=createAdminClient();
  const headers={Authorization:"Bearer "+key,"Content-Type":"application/json"};
  const scope=passageScope(docs);
  metrics.passagesScanned=scope.length;
  if(!scope.length)return finish("no_documents","not_requested");
  const hashes=scope.map(p=>p.hash);
  const [catalog,existing]=await Promise.all([
   measure("catalogMs",async()=>{const r=await fetch(OPENROUTER_BASE+"/embeddings/models",{headers,cache:"no-store",redirect:"error",signal});if(r.status===429){sharedEmbeddingRateGate.block(await readEmbeddingLimit(r));limited();return false;}return r.ok&&freeEmbeddingAvailable(JSON.parse(await boundedText(r,2000000)));}).catch(()=>false),
   measure("indexReadMs",()=>admin.rpc("nexus_gem_passage_status_v4",{p_user:userId,p_gem:gemId,p_hashes:hashes}).abortSignal(signal))
  ]);
  if(args.signal.aborted||deadline.aborted)return finish(args.signal.aborted?"aborted":"timeout");
  if(existing.error)return finish("index_read");
  if(!catalog)return finish(limited()?"embedding_rate_limit":"catalog_unavailable");
  if(!Array.isArray(existing.data))return finish("index_read");
  const plan=planIndexBatch(query,scope,existing.data);
  metrics.indexedBefore=plan.indexedBefore;
  const missing=plan.batch;
  let embeddingFailure:KnowledgeReason="embedding_provider";
  async function embed(input:string[],input_type:"search_query"|"search_document"){
   if(signal.aborted){embeddingFailure=args.signal.aborted?"aborted":"timeout";return null;}
   if(limited()){embeddingFailure="embedding_rate_limit";return null;}
   if(!await args.reserve().catch(()=>false)){embeddingFailure="quota";return null;}
   embeddingFailure="embedding_provider";
   return measure("embeddingMs",async()=>{
   const r=await fetch(OPENROUTER_BASE+"/embeddings",{method:"POST",headers,signal,cache:"no-store",redirect:"error",body:JSON.stringify({model:MODEL,input,input_type,dimensions:EMBEDDING_DIMENSIONS,encoding_format:"float",provider:embeddingRouting})});
   if(r.status===429){sharedEmbeddingRateGate.block(await readEmbeddingLimit(r));limited();embeddingFailure="embedding_rate_limit";return null;}
   if(!r.ok){void r.body?.cancel().catch(()=>{});return null;}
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
   const values=await embed(missing.map(d=>d.content),"search_document");
   if(!values)metrics.indexIssue=embeddingFailure;
   if(values&&!signal.aborted){
    phase="index_write";
    const {error}=await measure("indexWriteMs",()=>admin.from("nexus_gem_passage_vectors_v4").upsert(missing.map((d,i)=>({doc_id:d.id,passage_index:d.index,user_id:userId,gem_id:gemId,content_hash:d.hash,model_id:MODEL,embedding:vector(values[i]),updated_at:new Date().toISOString()})),{onConflict:"doc_id,passage_index,model_id"}).abortSignal(signal));
    if(error)return finish("index_write");
    metrics.indexWritten=missing.length;
   }
  }
  phase="vector_query";
  const {data,error}=await measure("vectorQueryMs",()=>admin.rpc("nexus_match_gem_passages_v4",{p_user:userId,p_gem:gemId,p_hashes:hashes,p_query:vector(q[0]),p_limit:12}).abortSignal(signal));
  if(error||!Array.isArray(data))return finish(args.signal.aborted?"aborted":deadline.aborted?"timeout":"vector_query");
  // Only passages present in the authenticated read, with matching content version.
  const {accepted,diagnostics}=rankPassageHits(query,data,scope);
  // Explicit fields from locally computed diagnostics, never merge RPC keys.
  metrics.rpcRows=diagnostics.rpcRows;
  metrics.rejectedScope=diagnostics.rejectedScope;
  metrics.rejectedVersion=diagnostics.rejectedVersion;
  metrics.rejectedInvalid=diagnostics.rejectedInvalid;
  metrics.rejectedLowScore=diagnostics.rejectedLowScore;
  metrics.rawBestSimilarity=diagnostics.rawBestSimilarity;
  metrics.vectorThreshold=diagnostics.vectorThreshold;
  metrics.weakThreshold=diagnostics.weakThreshold;
  metrics.lexicalThreshold=diagnostics.lexicalThreshold;
  metrics.weakAccepted=diagnostics.weakAccepted;
  metrics.lexicalSupported=diagnostics.lexicalSupported;
  const matches=accepted.flatMap(({doc:d,similarity})=>{
   metrics.bestSimilarity=Math.max(metrics.bestSimilarity??0,similarity);
   return [{docId:d.id,fileName:d.fileName,content:d.context}];
  });
  metrics.vectorMatches=matches.length;
   const selected=hybridContext(fallback,matches);
  noteSelected(metrics,selected,fallback,matches);
  metrics.totalMs=elapsed(started);
  return selected;
 }catch{return finish(args.signal.aborted?"aborted":deadline.aborted?"timeout":phase);}
}
