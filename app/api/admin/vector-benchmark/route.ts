import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {reserveRequest} from "../../../../lib/core/budget";
import {readJsonLimited} from "../../../../lib/core/request-guard";
import {runLiveVectorBenchmark} from "../../../../lib/core/live-vector-benchmark";
import {publishBenchmark,clearBenchmark,publicationEpoch} from "../../../../lib/core/developer-report";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
let lastRun=0,running=false;
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers});
export async function POST(req:Request){
 // Never trust a client-supplied owner identifier. Existing session and owner allowlist only.
 const user=await getCoreAdmin().catch(()=>null);
 if(!user||!isCoreOwnerId(user.id))return reply({error:"unauthorized"},401);
 const parsed=await readJsonLimited(req,512,4000);
 if(!parsed.ok)return reply({error:"invalid_request"},parsed.status);
 const body=parsed.value;
 if(body.action==="clear_public_report"&&Object.keys(body).length===1){clearBenchmark();return reply({ok:true});}
 if(body.action!=="run_fixed_benchmark"||typeof body.publish!=="boolean"||Object.keys(body).length!==2)return reply({error:"invalid_request"},400);
 if(process.env.NEXUS_SEMANTIC_EMBEDDINGS!=="true"||!process.env.NEXUS_EMBEDDING_KEY)return reply({error:"disabled"},503);
 const retryAfter=Math.max(1,Math.ceil((60000-(Date.now()-lastRun))/1000));
 if(running||Date.now()-lastRun<60000)return Response.json({error:"rate_limit",retryAfter:running?Math.max(5,retryAfter):retryAfter},{status:429,headers:{...headers,"Retry-After":String(running?Math.max(5,retryAfter):retryAfter)}});
 running=true;lastRun=Date.now();
 try{
  clearBenchmark();const epoch=publicationEpoch();
  const result=await runLiveVectorBenchmark({key:process.env.NEXUS_EMBEDDING_KEY,signal:req.signal,reserve:()=>reserveRequest(user.id,"chat",0)});
  if(!result.ok){
   const diagnostic={error:result.reason,phase:result.phase,httpStatus:result.httpStatus,attempts:result.attempts,limitSource:result.limitSource,retryAfter:result.retryAfter};
   console.warn("NEXUS VECTOR BENCHMARK",JSON.stringify(diagnostic));
   return result.reason==="rate_limit"?Response.json(diagnostic,{status:429,headers:{...headers,"Retry-After":String(result.retryAfter??60)}}):reply(diagnostic,502);
  }
  const published=body.publish&&publishBenchmark(result.report,epoch);
  return reply({report:result.report,published});
 }finally{running=false;}
}
