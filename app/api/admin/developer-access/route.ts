import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {developerAuthConfig} from "../../../../lib/core/developer-auth";
import {changeDeveloperAccess,developerAccessStatus} from "../../../../lib/core/developer-access-store";
import {parseDeveloperGrant} from "../../../../lib/core/developer-admin-policy";
import {readJsonLimited} from "../../../../lib/core/request-guard";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers});
async function owner(){const user=await getCoreAdmin().catch(()=>null);return user&&isCoreOwnerId(user.id)?user.id:null;}
export async function GET(){
 const id=await owner();if(!id)return reply({error:"unauthorized"},401);
 try{return reply({configured:!!developerAuthConfig(process.env),access:await developerAccessStatus(id)});}catch{return reply({error:"access_store_unavailable"},503);}
}
export async function POST(req:Request){
 const id=await owner();if(!id)return reply({error:"unauthorized"},401);
 const origin=req.headers.get("origin");if(origin!==new URL(process.env.NEXT_PUBLIC_APP_URL||req.url).origin)return reply({error:"invalid_origin"},403);
 const p=await readJsonLimited(req,512,4000);
 if(!p.ok)return reply({error:"invalid_request"},p.status);
 const grant=parseDeveloperGrant(p.value);if(!grant)return reply({error:"invalid_request"},400);
 if(grant.enabled&&!developerAuthConfig(process.env))return reply({error:"oauth_not_configured"},503);
 try{
  if(!await changeDeveloperAccess(id,p.value.enabled))return reply({error:"access_store_unavailable"},503);
  return reply({configured:!!developerAuthConfig(process.env),access:await developerAccessStatus(id)});
 }catch{return reply({error:"access_store_unavailable"},503);}
}
