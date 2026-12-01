import {HAIKU_BENCHMARK_MODEL,BENCHMARK_CAP_MICROUSD} from "./benchmark-key-policy.ts";
import {scoreBenchmark,type BenchmarkCase} from "./model-benchmark.ts";
import {readSseData} from "./sse-data.ts";
import {paidRejectionCost,knownMicroUsd} from "./credit-settlement.ts";
import {streamedTokenRate,responseMetrics} from "./response-metrics.ts";
type Route={model:{id:string};reserve:number;maxCompletionTokens:number;maxPrice:{prompt:number;completion:number;request:number;image:number}};
type Deps={reserve:(amount:number)=>Promise<boolean>;settle:(cost:number)=>Promise<boolean>;open:(body:Record<string,unknown>,signal:AbortSignal)=>Promise<Response>;now?:()=>number};
const costOf=(usage:unknown):number|undefined=>{
 const v=(usage as {cost?:unknown}|null)?.cost;
 return typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1000000?Math.ceil(v*1e6):undefined;
};
/** No caller-selected provider, arbitrary prompt, retry, fallback or inferred zero cost. */
export async function runHaikuBenchmark(test:BenchmarkCase,route:Route,deps:Deps){
 const now=deps.now??Date.now,start=now();
 const result=(error:string,extra:Record<string,unknown>={})=>({caseId:test.id,model:HAIKU_BENCHMARK_MODEL,measured:false,passed:false,error,elapsedMs:now()-start,...extra});
 if(route.model.id!==HAIKU_BENCHMARK_MODEL||!Number.isSafeInteger(route.reserve)||route.reserve<1||route.reserve>BENCHMARK_CAP_MICROUSD||
   !Number.isSafeInteger(route.maxCompletionTokens)||route.maxCompletionTokens<1||route.maxCompletionTokens>256||
   ![route.maxPrice.prompt,route.maxPrice.completion].every(p=>Number.isFinite(p)&&p>0)||route.maxPrice.request!==0||route.maxPrice.image!==0)return result("invalid_route");
 if(!await deps.reserve(route.reserve))return result("reservation_denied");
 const settle=async(cost:unknown)=>knownMicroUsd(cost)&&await deps.settle(cost).catch(()=>false);
 const providerStarted=now();
 let response:Response;
 try{
  response=await deps.open({model:HAIKU_BENCHMARK_MODEL,messages:[{role:"user",content:test.prompt}],max_completion_tokens:route.maxCompletionTokens,
   modalities:["text"],stream:true,stream_options:{include_usage:true},usage:{include:true},
   provider:{max_price:route.maxPrice,allow_fallbacks:false}},AbortSignal.timeout(120000));
 }catch{return result("provider_connection_unresolved");}
 if(!response.ok){await response.body?.cancel().catch(()=>{});const settled=await settle(paidRejectionCost(response.status));return result("provider_rejected",{status:response.status,settled});}
 if(!response.body||!response.headers.get("content-type")?.includes("text/event-stream")){await response.body?.cancel().catch(()=>{});return result("invalid_stream_unresolved");}
 let answer="",usage:unknown,first:number|undefined,providerFirst:number|undefined,done=false,finish="",bad=false,seenModel=false;
 try{
  for await(const frame of readSseData(response.body)){
   if(frame==="[DONE]"){done=true;break;}
   let e:any;try{e=JSON.parse(frame);}catch{bad=true;continue;}
   if(e.error){bad=true;continue;}
   if(e.model!==undefined){if(e.model!==HAIKU_BENCHMARK_MODEL)bad=true;else seenModel=true;}
   if(e.usage!==undefined&&e.usage!==null)usage=e.usage;
   const c=e.choices?.[0];if(typeof c?.finish_reason==="string")finish=c.finish_reason;
   if(typeof c?.delta?.content==="string"&&c.delta.content.length){if(first===undefined){first=now()-start;providerFirst=now()-providerStarted;}answer+=c.delta.content;if(answer.length>16384){bad=true;break;}}
  }
 }catch{bad=true;}
 const totalMs=now()-start,providerBodyMs=now()-providerStarted;
 const actual=done&&!bad?costOf(usage):undefined;
 const settled=await settle(actual);
 const metrics=responseMetrics(usage,0,0,{latencyMs:totalMs,firstTokenMs:first,webSourceCount:0,costMicrousd:actual,stageMs:{providerFirstContent:providerFirst,providerBody:providerBodyMs}});
 const measured=Boolean(done&&!bad&&seenModel&&settled&&!metrics.estimated&&first!==undefined&&finish==="stop"&&actual!==undefined&&actual<=route.reserve);
 return {caseId:test.id,category:test.category,model:HAIKU_BENCHMARK_MODEL,mode:"isolated_provider_stream",measured,passed:measured&&scoreBenchmark(test,answer),settled,elapsedMs:now()-start,totalMs,firstTokenMs:first??null,tokenRate:streamedTokenRate(metrics)??null,promptTokens:metrics.estimated?null:metrics.promptTokens,completionTokens:metrics.estimated?null:metrics.completionTokens,costMicrousd:actual??null,plannerMode:null,...(!measured?{error:"measurement_or_settlement_incomplete"}:{})};
}
