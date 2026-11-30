import {workosDiscovery} from "../../../lib/core/workos-discovery";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(){
 const result=await workosDiscovery(process.env);
 const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
 return result.metadata?Response.json(result.metadata,{status:result.status,headers}):Response.json({error:result.status===404?"not_found":"discovery_unavailable"},{status:result.status,headers});
}
