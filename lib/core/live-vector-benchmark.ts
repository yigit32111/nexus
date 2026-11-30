import {diagnosticQueries,diagnosticDocs,evaluateDiagnosticVectors} from "./diagnostic-fixtures.ts";
import {EMBEDDING_MODEL,EMBEDDING_DIMENSIONS,parsePersistentEmbeddings} from "./embedding-compat.ts";
import {freeEmbeddingAvailable} from "./semantic-retrieval.ts";
import {passageScope} from "./passage-retrieval.ts";
import {OPENROUTER_BASE} from "./free-catalog.ts";
import {boundedText} from "./chat-web-research.ts";
type Failure="disabled"|"quota"|"catalog"|"provider"|"timeout"|"embedding_cost"|"embedding_model"|"embedding_shape"|"embedding_dimensions"|"embedding_values";
export type BenchmarkReport={mode:"live_embedding_local_ranking";providerTested:true;databaseTested:false;model:string;elapsedMs:number;passed:number;total:number;cases:ReturnType<typeof evaluateDiagnosticVectors>;completedAt:string};
type Result={ok:true;report:BenchmarkReport}|{ok:false;reason:Failure};
export async function runLiveVectorBenchmark(args:{key:string;signal:AbortSignal;reserve:()=>Promise<boolean>;fetcher?:typeof fetch}):Promise<Result>{
 const start=performance.now();
 if(!args.key)return {ok:false,reason:"disabled"};
 const fetcher=args.fetcher??fetch;
 const signal=AbortSignal.any([args.signal,AbortSignal.timeout(20000)]);
 const headers={Authorization:"Bearer "+args.key,"Content-Type":"application/json"};
 const request={headers,signal,cache:"no-store" as const,redirect:"error" as const};
 try{
  const catalog=await fetcher(OPENROUTER_BASE+"/embeddings/models",request);
  if(!catalog.ok||!freeEmbeddingAvailable(JSON.parse(await boundedText(catalog,2000000))))return {ok:false,reason:"catalog"};
  const scope=passageScope(diagnosticDocs);
  async function embed(input:string[],input_type:"search_query"|"search_document"){
   if(signal.aborted)return {ok:false,reason:"timeout"} as const;
   if(!await args.reserve().catch(()=>false))return {ok:false,reason:"quota"} as const;
   const response=await fetcher(OPENROUTER_BASE+"/embeddings",{...request,method:"POST",body:JSON.stringify({model:EMBEDDING_MODEL,input,input_type,dimensions:EMBEDDING_DIMENSIONS,encoding_format:"float",provider:{allow_fallbacks:false,max_price:{prompt:0,completion:0,request:0,image:0}}})});
   if(!response.ok)return {ok:false,reason:"provider"} as const;
   return parsePersistentEmbeddings(JSON.parse(await boundedText(response,1500000)),input.length);
  }
  const q=await embed(diagnosticQueries.map(x=>x.query),"search_query");
  if(!q.ok)return q;
  const docs=await embed(scope.map(p=>p.content),"search_document");
  if(!docs.ok)return docs;
  const cases=evaluateDiagnosticVectors(docs.vectors,q.vectors);
  return {ok:true,report:{mode:"live_embedding_local_ranking",providerTested:true,databaseTested:false,model:EMBEDDING_MODEL,elapsedMs:Math.round(performance.now()-start),passed:cases.filter(c=>c.pass).length,total:cases.length,cases,completedAt:new Date().toISOString()}};
 }catch{return {ok:false,reason:signal.aborted?"timeout":"provider"};}
}
