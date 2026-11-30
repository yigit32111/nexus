import {developerAuthConfig,DEVELOPER_RESOURCE,DEVELOPER_SCOPE} from "../../../../../lib/core/developer-auth";
export const dynamic="force-dynamic";
export function GET(){
 const config=developerAuthConfig(process.env);
 if(!config)return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});
 return Response.json({resource:DEVELOPER_RESOURCE,authorization_servers:[config.issuer],scopes_supported:[DEVELOPER_SCOPE],bearer_methods_supported:["header"]},{headers:{"Cache-Control":"no-store"}});
}
