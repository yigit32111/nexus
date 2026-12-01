import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {readJsonLimited} from "../../../../lib/core/request-guard";
import {parseBenchmarkInput} from "../../../../lib/core/model-benchmark-policy";
import {changeModelBenchmarkGrant,modelBenchmarkStatus,runModelBenchmark} from "../../../../lib/core/model-benchmark";
import {benchmarkOAuthConfig} from "../../../../lib/core/benchmark-oauth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
async function owner(){const user=await getCoreAdmin().catch(()=>null);return user&&isCoreOwnerId(user.id)?user.id:null;}
export async function GET(){
 const id=await owner();if(!id)return reply({error:"unauthorized"},401);
 try{return reply({access:await modelBenchmarkStatus(id),remoteConfigured:!!benchmarkOAuthConfig()});}catch{return reply({error:"benchmark_store_unavailable"},503);}
}
export async function POST(req:Request){
 const id=await owner();if(!id)return reply({error:"unauthorized"},401);
 if(req.headers.get("origin")!==new URL(process.env.NEXT_PUBLIC_APP_URL||req.url).origin)return reply({error:"invalid_origin"},403);
 const p=await readJsonLimited(req,8192,4000);if(!p.ok)return reply({error:"invalid_request"},p.status);
 const b=p.value;
 try{
  if(b.action==="grant"&&Object.keys(b).length===2&&typeof b.remote==="boolean"){
   if(b.remote&&!benchmarkOAuthConfig())return reply({error:"oauth_not_configured"},503);
   if(!await changeModelBenchmarkGrant(id,true,b.remote))return reply({error:"grant_already_active_or_unavailable"},409);
   return reply({access:await modelBenchmarkStatus(id),remoteConfigured:!!benchmarkOAuthConfig()});
  }
  if(b.action==="revoke"&&Object.keys(b).length===1){
   if(!await changeModelBenchmarkGrant(id,false))return reply({error:"revoke_failed"},503);
   return reply({access:await modelBenchmarkStatus(id),remoteConfigured:!!benchmarkOAuthConfig()});
  }
  if(b.action==="run"&&Object.keys(b).length===3){
   const input=parseBenchmarkInput({model:b.model,prompt:b.prompt});if(!input)return reply({error:"invalid_input"},400);
   return reply({result:await runModelBenchmark(id,input,false),access:await modelBenchmarkStatus(id),remoteConfigured:!!benchmarkOAuthConfig()});
  }
  return reply({error:"invalid_request"},400);
 }catch{return reply({error:"benchmark_failed_or_limit_reached"},503);}
}
