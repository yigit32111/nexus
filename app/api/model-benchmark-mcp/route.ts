import {BENCHMARK_RESOURCE_METADATA,benchmarkOAuthConfig,benchmarkScope,verifyBenchmarkBearer} from "../../../lib/core/benchmark-oauth";
import {isCoreOwnerId} from "../../../lib/core/permissions";
import {parseBenchmarkInput,BENCHMARK_MODEL} from "../../../lib/core/model-benchmark-policy";
import {modelBenchmarkStatus,runModelBenchmark} from "../../../lib/core/model-benchmark";
import {readJsonLimited} from "../../../lib/core/request-guard";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const tools=[
 {name:"get_model_benchmark_status",description:"Read the remaining time, call count and reserved budget of the owner-approved test grant. No user data.",inputSchema:{type:"object",properties:{},additionalProperties:false},annotations:{readOnlyHint:true,idempotentHint:true}},
 {name:"run_model_benchmark",description:"Send one fictional, non-sensitive test prompt to NEXUS Auto (free only) or Claude Haiku 5.5. Requires an unexpired explicitly approved remote test grant; paid calls consume real API credits. Returns the reply and measured timing, token and cost statistics. No user data, tools, web, attachments or conversation history.",inputSchema:{type:"object",properties:{model:{type:"string",enum:["auto",BENCHMARK_MODEL]},prompt:{type:"string",minLength:1,maxLength:2400}},required:["model","prompt"],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false,openWorldHint:true}}
];
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
export async function POST(req:Request){
 const c=benchmarkOAuthConfig();
 if(!c)return new Response(null,{status:404,headers});
 const origin=req.headers.get("origin");
 if(origin&&origin!=="https://nexus-ifn5.onrender.com")return new Response(null,{status:403,headers});
 if(!await verifyBenchmarkBearer(req.headers.get("authorization"),c,req.signal))return new Response(null,{status:401,headers:{...headers,"WWW-Authenticate":'Bearer resource_metadata="'+BENCHMARK_RESOURCE_METADATA+'", scope="'+benchmarkScope(c)+'"'}});
 const owner=process.env.NEXUS_ADMIN_USER_ID?.trim()||"";
 if(!isCoreOwnerId(owner))return new Response(null,{status:503,headers});
 const parsed=await readJsonLimited(req,8192,4000);
 if(!parsed.ok)return Response.json({jsonrpc:"2.0",id:null,error:{code:-32700,message:"Invalid JSON request"}},{status:parsed.status,headers});
 const b=parsed.value,id=b.id??null;
 const error=(code:number,message:string)=>Response.json({jsonrpc:"2.0",id,error:{code,message}},{headers});
 const result=(r:unknown)=>Response.json({jsonrpc:"2.0",id,result:r},{headers});
 const toolResult=(r:unknown,isError=false)=>result({content:[{type:"text",text:JSON.stringify(r)}],isError});
 if(b.jsonrpc!=="2.0"||typeof b.method!=="string")return error(-32600,"Invalid request");
 if(b.id===undefined&&["notifications/initialized","notifications/cancelled"].includes(b.method))return new Response(null,{status:202,headers});
 if(typeof id!=="string"&&!(typeof id==="number"&&Number.isSafeInteger(id)))return error(-32600,"Invalid id");
 if(b.method==="initialize")return result({protocolVersion:["2025-03-26","2025-06-18","2025-11-25"].includes(b.params?.protocolVersion)?b.params.protocolVersion:"2025-11-25",capabilities:{tools:{listChanged:false}},serverInfo:{name:"nexus-model-benchmark",version:"1.0.0"},instructions:"Only bounded, owner-approved test prompts. Paid calls consume actual provider credits. No admin actions or account data."});
 if(b.method==="ping")return result({});
 if(b.method==="tools/list")return result({tools});
 if(b.method!=="tools/call"||!record(b.params))return error(-32601,"Method not found");
 try{
  const access=await modelBenchmarkStatus(owner);
  if(b.params.name==="get_model_benchmark_status"&&(b.params.arguments===undefined||(record(b.params.arguments)&&Object.keys(b.params.arguments).length===0)))return toolResult(access);
  if(b.params.name!=="run_model_benchmark")return error(-32602,"Unknown tool");
  if(!access.active||!access.remoteAllowed)return toolResult({error:"owner_remote_grant_required"},true);
  const input=parseBenchmarkInput(b.params.arguments);if(!input)return error(-32602,"Invalid model or prompt");
  return toolResult(await runModelBenchmark(owner,input,true));
 }catch{return toolResult({error:"benchmark_failed_or_limit_reached"},true);}
}
export async function GET(){return new Response(null,{status:benchmarkOAuthConfig()?405:404,headers:{...headers,Allow:"POST"}});}
