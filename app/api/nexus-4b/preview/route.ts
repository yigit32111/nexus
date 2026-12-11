import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {hasOwnerChatAccess} from "../../../../lib/core/budget";
import {readJsonLimited} from "../../../../lib/core/request-guard";
import {parsePreviewInput,previewConfig,reservePreview,requestNexus4b} from "../../../../lib/providers/nexus-4b-preview";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
async function authorized(){
 try{const user=await getCoreAdmin();return !!user&&isCoreOwnerId(user.id)&&await hasOwnerChatAccess(user.id);}catch{return false;}
}
export async function GET(){
 if(!await authorized())return reply({error:"unauthorized"},403);
 return reply({enabled:!!previewConfig(process.env)});
}
export async function POST(req:Request){
 if(!await authorized())return reply({error:"unauthorized"},403);
 try{if(req.headers.get("origin")!==new URL(process.env.NEXT_PUBLIC_APP_URL||req.url).origin)return reply({error:"invalid_origin"},403);}catch{return reply({error:"invalid_origin"},403);}
 if(!previewConfig(process.env))return reply({error:"preview_disabled"},503);
 const p=await readJsonLimited(req,8192,4000);
 if(!p.ok)return reply({error:"invalid_request"},p.status);
 const input=parsePreviewInput(p.value);if(!input)return reply({error:"invalid_request"},400);
 const reservation=await reservePreview(process.env,req.signal);
 if(reservation!=="allowed")return reply({error:reservation==="limited"?"preview_limit":"quota_unavailable"},reservation==="limited"?429:503);
 const result=await requestNexus4b(input,process.env,req.signal);
 if(!result)return reply({error:"worker_unavailable",retry:false},502);
 return reply(result);
}
