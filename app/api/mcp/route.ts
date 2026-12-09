import {readJsonLimited} from "../../../lib/core/request-guard";
import {handleDeveloperRpc} from "../../../lib/core/developer-mcp";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
// Fixed deployment origin; never trust a caller-controlled Host header for authentication.
const allowedOrigin="https://nexus-ifn5.onrender.com";
function blocked(req:Request){
 if(process.env.NEXUS_MCP_ENABLED==="false")return new Response(null,{status:404,headers});
 const origin=req.headers.get("origin");
 if(origin&&origin!==allowedOrigin)return new Response(null,{status:403,headers});
 return null;
}
export async function POST(req:Request){
 const denied=blocked(req);if(denied)return denied;
 const parsed=await readJsonLimited(req,16384,4000);
 if(!parsed.ok)return Response.json({jsonrpc:"2.0",id:null,error:{code:-32700,message:"Invalid or oversized JSON request"}},{status:parsed.status,headers});
 const reply=handleDeveloperRpc(parsed.value);
 return reply.status===202?new Response(null,{status:202,headers}):Response.json(reply.body,{status:reply.status,headers});
}
export async function GET(req:Request){return blocked(req)??new Response(null,{status:405,headers:{...headers,Allow:"POST"}});}
export async function DELETE(req:Request){return blocked(req)??new Response(null,{status:405,headers:{...headers,Allow:"POST"}});}
