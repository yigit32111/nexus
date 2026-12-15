import {readJsonLimited} from "../../../lib/core/request-guard";
import {handleDeveloperRpc} from "../../../lib/core/developer-mcp";
import {publicMcpOriginAllowed,createPublicMcpGate} from "../../../lib/core/public-mcp-guard";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
// Public synthetic endpoint, not an authentication mechanism.
const gate=createPublicMcpGate();
function blocked(req:Request){
 if(process.env.NEXUS_MCP_ENABLED==="false")return new Response(null,{status:404,headers});
 const origin=req.headers.get("origin");
 if(!publicMcpOriginAllowed(origin,process.env.NEXUS_MCP_ALLOWED_ORIGIN))return new Response(null,{status:403,headers});
 return null;
}
export async function POST(req:Request){
 const denied=blocked(req);if(denied)return denied;
 const slot=gate.acquire();
 if(!slot.ok)return Response.json({jsonrpc:"2.0",id:null,error:{code:-32000,message:"Public diagnostics temporarily busy"}},{status:429,headers:{...headers,"Retry-After":String(slot.retryAfter)}});
 try{
  const parsed=await readJsonLimited(req,16384,4000);
  if(!parsed.ok)return Response.json({jsonrpc:"2.0",id:null,error:{code:-32700,message:"Invalid or oversized JSON request"}},{status:parsed.status,headers});
  const reply=handleDeveloperRpc(parsed.value);
  return reply.status===202?new Response(null,{status:202,headers}):Response.json(reply.body,{status:reply.status,headers});
 }finally{slot.release();}
}
export async function GET(req:Request){return blocked(req)??new Response(null,{status:405,headers:{...headers,Allow:"POST"}});}
export async function DELETE(req:Request){return blocked(req)??new Response(null,{status:405,headers:{...headers,Allow:"POST"}});}
