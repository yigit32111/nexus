import {diagnosticQueries,diagnosticDocs,evaluateDiagnosticVectors} from "./diagnostic-fixtures.ts";
import {EMBEDDING_MODEL,EMBEDDING_DIMENSIONS,parsePersistentEmbeddings} from "./embedding-compat.ts";
import {freeEmbeddingAvailable} from "./semantic-retrieval.ts";
import {passageScope} from "./passage-retrieval.ts";
import {OPENROUTER_BASE} from "./free-catalog.ts";
import {boundedText} from "./chat-web-research.ts";
import {embeddingRouting,EmbeddingRateGate,sharedEmbeddingRateGate,readEmbeddingLimit,type EmbeddingLimit} from "./embedding-rate-limit.ts";
type Failure="rate_limit"|"disabled"|"quota"|"catalog"|"provider_http"|"provider_network"|"provider_payload"|"timeout"|"embedding_cost"|"embedding_model"|"embedding_shape"|"embedding_dimensions"|"embedding_values"|"ranking";
type Phase="catalog"|"query"|"document"|"ranking";
type Failed={ok:false;reason:Failure;phase?:Phase;httpStatus?:number;attempts?:number;limitSource?:EmbeddingLimit["limitSource"];retryAfter?:number};
type Vectors={ok:true;vectors:number[][]}|Failed;
export type BenchmarkReport={mode:"live_embedding_local_ranking";providerTested:true;databaseTested:false;model:string;elapsedMs:number;passed:number;total:number;cases:ReturnType<typeof evaluateDiagnosticVectors>;completedAt:string;embeddingCalls?:number;singletonFallback?:boolean};
type Result={ok:true;report:BenchmarkReport}|Failed;
const BATCH_REJECTION=new Set([400,413,422]);
const MAX_CALLS=12;
export async function runLiveVectorBenchmark(args:{key:string;signal:AbortSignal;reserve:()=>Promise<boolean>;fetcher?:typeof fetch;rateGate?:EmbeddingRateGate}):Promise<Result>{
 const start=performance.now();
 if(!args.key)return {ok:false,reason:"disabled"};
 const fetcher=args.fetcher??fetch;
 const gate=args.rateGate??(args.fetcher?new EmbeddingRateGate():sharedEmbeddingRateGate);
 const signal=AbortSignal.any([args.signal,AbortSignal.timeout(30000)]);
 const headers={Authorization:"Bearer "+args.key,"Content-Type":"application/json"};
 const request={headers,signal,cache:"no-store" as const,redirect:"error" as const};
 let phase:Phase="catalog",attempts=0,singletonFallback=false;
 const fail=(reason:Failure,httpStatus?:number,limit?:EmbeddingLimit):Failed=>({ok:false,reason,phase,attempts,...(httpStatus===undefined?{}:{httpStatus}),...limit});
 try{
  const blocked=gate.current();if(blocked)return fail("rate_limit",429,blocked);
  const catalog=await fetcher(OPENROUTER_BASE+"/embeddings/models",request);
  if(catalog.status===429){const limit=await readEmbeddingLimit(catalog);gate.block(limit);return fail("rate_limit",429,limit);}
  if(!catalog.ok)return fail("catalog",catalog.status);
  let catalogPayload:unknown;
  try{catalogPayload=JSON.parse(await boundedText(catalog,2000000));}catch{return fail(signal.aborted?"timeout":"provider_payload");}
  if(!freeEmbeddingAvailable(catalogPayload))return fail("catalog");
  const scope=passageScope(diagnosticDocs);
  async function embed(input:string[],input_type:"search_query"|"search_document"):Promise<Vectors>{
   if(signal.aborted)return fail("timeout");
   const blocked=gate.current();if(blocked)return fail("rate_limit",429,blocked);
   if(attempts>=MAX_CALLS||!await args.reserve().catch(()=>false))return fail("quota");
   attempts++;
   const response=await fetcher(OPENROUTER_BASE+"/embeddings",{...request,method:"POST",body:JSON.stringify({model:EMBEDDING_MODEL,input,input_type,dimensions:EMBEDDING_DIMENSIONS,encoding_format:"float",provider:embeddingRouting})});
   if(response.status===429){const limit=await readEmbeddingLimit(response);gate.block(limit);return fail("rate_limit",429,limit);}
   if(!response.ok){void response.body?.cancel().catch(()=>{});return fail("provider_http",response.status);}
   let payload:unknown;
   try{payload=JSON.parse(await boundedText(response,1500000));}catch{return fail(signal.aborted?"timeout":"provider_payload");}
   const parsed=parsePersistentEmbeddings(payload,input.length);
   return parsed.ok?{ok:true,vectors:parsed.vectors}:fail(parsed.reason);
  }
  async function embedGroup(input:string[],kind:"search_query"|"search_document"):Promise<Vectors>{
   const first=await embed(input,kind);
   // Retry only explicit request-format/size rejections, never auth, quota, payment, 429, server errors or cost/identity failures.
   if(first.ok||input.length<=1||first.reason!=="provider_http"||!BATCH_REJECTION.has(first.httpStatus??0))return first;
   singletonFallback=true;
   const vectors:number[][]=[];
   for(const value of input){const one=await embed([value],kind);if(!one.ok)return one;vectors.push(one.vectors[0]);}
   return {ok:true,vectors};
  }
  phase="query";
  const q=await embedGroup(diagnosticQueries.map(x=>x.query),"search_query");
  if(!q.ok)return q;
  phase="document";
  const docs=await embedGroup(scope.map(p=>p.content),"search_document");
  if(!docs.ok)return docs;
  phase="ranking";
  const cases=evaluateDiagnosticVectors(docs.vectors,q.vectors);
  return {ok:true,report:{mode:"live_embedding_local_ranking",providerTested:true,databaseTested:false,model:EMBEDDING_MODEL,elapsedMs:Math.round(performance.now()-start),passed:cases.filter(c=>c.pass).length,total:cases.length,cases,completedAt:new Date().toISOString(),embeddingCalls:attempts,singletonFallback}};
 }catch{return fail(signal.aborted?"timeout":phase==="ranking"?"ranking":"provider_network");}
}
