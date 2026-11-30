import {developerAuthConfig,verifyDeveloperBearer,RESOURCE_METADATA,developerOAuthScope} from "../../../lib/core/developer-auth";
import {developerAccessStatus,claimDeveloperBenchmark,developerLeaseActive,finishDeveloperBenchmark} from "../../../lib/core/developer-access-store";
import {isCoreOwnerId,isCoreAdminId} from "../../../lib/core/permissions";
import {previewAdministrativeAction} from "../../../lib/core/developer-admin-policy";
import {developerAdminStatus} from "../../../lib/core/developer-admin-status";
import {reserveRequest} from "../../../lib/core/budget";
import {runLiveVectorBenchmark} from "../../../lib/core/live-vector-benchmark";
import {readJsonLimited} from "../../../lib/core/request-guard";
import {handleDeveloperRpc} from "../../../lib/core/developer-mcp";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=45;
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const authChallenge=(scope:string)=>'Bearer resource_metadata="'+RESOURCE_METADATA+'", scope="'+scope+'"';
const schema={type:"object",properties:{},additionalProperties:false};
const tools=(scope:string)=>[
 {name:"get_developer_access_status",description:"Read the fixed benchmark authorization window and last execution status. No user data.",inputSchema:schema,annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},securitySchemes:[{type:"oauth2",scopes:[scope]}]},
 {name:"run_live_vector_benchmark",description:"Run the real free embedding provider on six fixed fictional test queries and four fixed documents. Requires an active owner grant and consumes bounded normal request quota. No user documents or DB writes of vectors.",inputSchema:schema,annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false,openWorldHint:true},securitySchemes:[{type:"oauth2",scopes:[scope]}]},
 {name:"get_developer_admin_status",description:"Read bounded aggregate system limits, usage counts and embedding/billing availability. Requires an active owner grant. No private user records or raw logs.",inputSchema:schema,annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},securitySchemes:[{type:"oauth2",scopes:[scope]}]},
 {name:"preview_admin_action",description:"Validate a proposed administrative action without reading or modifying any target account, payment or credit. This is an inert preview, not approval or execution. Requires active owner grant.",inputSchema:{type:"object",properties:{action:{type:"string",enum:["delete_user","adjust_credit","pause_payments","resume_payments"]},userId:{type:"string",description:"Exact non-admin account UUID for delete_user or adjust_credit"},deltaMicrousd:{type:"integer",description:"Proposed adjustment in millionths of a US dollar (only adjust_credit)",minimum:-5000000,maximum:5000000}},required:["action"],additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},securitySchemes:[{type:"oauth2",scopes:[scope]}]}
];
function json(value:unknown,status=200){return Response.json(value,{status,headers});}
function result(id:string|number,value:unknown,isError=false){return json({jsonrpc:"2.0",id,result:{content:[{type:"text",text:JSON.stringify(value)}],isError}});}
export async function POST(req:Request){
 const c=developerAuthConfig(process.env);
 if(!c)return new Response(null,{status:404,headers});
 if(req.headers.get("origin")&&req.headers.get("origin")!=="https://nexus-ifn5.onrender.com")return new Response(null,{status:403,headers});
 const scope=developerOAuthScope(c);
 if(!await verifyDeveloperBearer(req.headers.get("authorization"),c,req.signal)){
  console.warn("NEXUS DEVELOPER MCP authorization rejected",{provider:c.mode,hasBearer:!!req.headers.get("authorization")});
  return new Response(null,{status:401,headers:{...headers,"WWW-Authenticate":authChallenge(scope)}});
 }
 const parsed=await readJsonLimited(req,16384,4000);
 if(!parsed.ok)return json({jsonrpc:"2.0",id:null,error:{code:-32700,message:"Invalid JSON request"}},parsed.status);
 const v=parsed.value;
 if(v.jsonrpc!=="2.0"||typeof v.method!=="string")return json({jsonrpc:"2.0",id:null,error:{code:-32600,message:"Invalid Request"}},400);
 if(v.method==="initialize"||v.method==="ping"||v.method==="notifications/initialized"||v.method==="notifications/cancelled"){
  const r=handleDeveloperRpc(v);
  return r.status===202?new Response(null,{status:202,headers}):json(r.body,r.status);
 }
 const id=v.id;
 if(typeof id!=="string"&&!(typeof id==="number"&&Number.isSafeInteger(id)))return json({jsonrpc:"2.0",id:null,error:{code:-32600,message:"Invalid Request"}},400);
 if(v.method==="tools/list")return json({jsonrpc:"2.0",id,result:{tools:tools(scope)}});
 const p=v.params;
 if(v.method!=="tools/call"||!p||typeof p!=="object"||Array.isArray(p)||typeof p.name!=="string"||(p.arguments!==undefined&&(!p.arguments||typeof p.arguments!=="object"||Array.isArray(p.arguments))))return json({jsonrpc:"2.0",id,error:{code:-32602,message:"Invalid tool call"}});
 if(p.name!=="preview_admin_action"&&p.arguments&&Object.keys(p.arguments).length)return json({jsonrpc:"2.0",id,error:{code:-32602,message:"Unexpected arguments"}});
 const owner=process.env.NEXUS_ADMIN_USER_ID??"";
 if(!isCoreOwnerId(owner))return result(id,{error:"owner_not_configured"},true);
 if(p.name==="get_developer_access_status"){
  try{return result(id,await developerAccessStatus(owner));}catch{return result(id,{error:"access_store_unavailable"},true);}
 }
 if(p.name==="get_developer_admin_status"||p.name==="preview_admin_action"){
  try{
   if(!(await developerAccessStatus(owner))?.enabled)return result(id,{error:"owner_grant_inactive"},true);
   if(p.name==="get_developer_admin_status"){const status=await developerAdminStatus(owner);return status?result(id,status):result(id,{error:"owner_grant_inactive"},true);}
   const preview=previewAdministrativeAction(p.arguments,isCoreAdminId);
   return preview?result(id,preview):result(id,{error:"invalid_or_protected_target"},true);
  }catch{return result(id,{error:"admin_preview_unavailable"},true);}
 }
 if(p.name!=="run_live_vector_benchmark")return json({jsonrpc:"2.0",id,error:{code:-32602,message:"Unknown tool"}});
 if(process.env.NEXUS_SEMANTIC_EMBEDDINGS!=="true"||!process.env.NEXUS_EMBEDDING_KEY)return result(id,{error:"embedding_disabled"},true);
 let lease:string|null=null,passed=false;
 try{
  lease=await claimDeveloperBenchmark(owner);
  if(!lease)return result(id,{error:"owner_grant_inactive_or_cooldown"},true);
  const activeLease=lease;
  const report=await runLiveVectorBenchmark({key:process.env.NEXUS_EMBEDDING_KEY,signal:req.signal,reserve:async()=>await developerLeaseActive(owner,activeLease)&&await reserveRequest(owner,"chat",0)});
  passed=report.ok&&report.report.passed===report.report.total;
  if(!await developerLeaseActive(owner,activeLease))return result(id,{error:"owner_grant_revoked_or_expired"},true);
  return result(id,report,!report.ok);
 }catch{return result(id,{error:"developer_benchmark_unavailable"},true);}
 finally{if(lease)await finishDeveloperBenchmark(owner,lease,passed).catch(()=>{});}
}
export async function GET(req:Request){
 const c=developerAuthConfig(process.env);
 if(!c)return new Response(null,{status:404,headers});
 if(req.headers.get("origin")&&req.headers.get("origin")!=="https://nexus-ifn5.onrender.com")return new Response(null,{status:403,headers});
 if(!await verifyDeveloperBearer(req.headers.get("authorization"),c,req.signal))return new Response(null,{status:401,headers:{...headers,"WWW-Authenticate":authChallenge(developerOAuthScope(c))}});
 return new Response(null,{status:405,headers:{...headers,Allow:"POST"}});
}
export function DELETE(){return developerAuthConfig(process.env)?new Response(null,{status:405,headers:{...headers,Allow:"POST"}}):new Response(null,{status:404,headers});}
