import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {readJsonLimited} from "../../../../lib/core/request-guard";
import {benchmarkCase} from "../../../../lib/core/model-benchmark";
import {paidBenchmarkConfigured,paidBenchmarkStatus,paidBenchmarkPreflight,openPaidBenchmark,revokePaidBenchmark,executePaidBenchmark} from "../../../../lib/core/haiku-benchmark-server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers});
async function owner(){const user=await getCoreAdmin().catch(()=>null);return user&&isCoreOwnerId(user.id)?user.id:null;}
export async function GET(){
 const id=await owner();if(!id)return reply({error:"unauthorized"},401);
 if(!paidBenchmarkConfigured())return reply({configured:false});
 try{return reply(await paidBenchmarkStatus(id));}catch{return reply({configured:false,error:"benchmark_store_unavailable"},503);}
}
export async function POST(req:Request){
 const id=await owner();if(!id)return reply({error:"unauthorized"},401);
 if(req.headers.get("origin")!==new URL(process.env.NEXT_PUBLIC_APP_URL||req.url).origin)return reply({error:"invalid_origin"},403);
 const p=await readJsonLimited(req,512,4000);if(!p.ok)return reply({error:"invalid_request"},p.status);
 const v=p.value;
 try{
  if(v.action==="revoke"&&Object.keys(v).length===1)return reply({ok:await revokePaidBenchmark(id)});
  if(!paidBenchmarkConfigured())return reply({error:"paid_benchmark_disabled"},503);
  if(v.action==="preflight"&&Object.keys(v).length===1)return reply(await paidBenchmarkPreflight(id));
  if(v.action==="open"&&Object.keys(v).length===1){
   const check=await openPaidBenchmark(id);
   if(!check.ok)return reply({error:check.reason},409);
   return reply(await paidBenchmarkStatus(id));
  }
  const c=benchmarkCase(v.caseId);
  if(v.action!=="run"||Object.keys(v).length!==2||!c)return reply({error:"invalid_fixed_case"},400);
  const result=await executePaidBenchmark(id,c);
  return reply(result,"measured" in result?200:409);
 }catch{return reply({error:"benchmark_unavailable_or_pending"},503);}
}
