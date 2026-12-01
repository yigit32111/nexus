import {BENCHMARK_RESOURCE,benchmarkOAuthConfig,benchmarkScope} from "../../../../../lib/core/benchmark-oauth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(){
 const c=benchmarkOAuthConfig();const headers={"Cache-Control":"no-store"};
 if(!c)return new Response(null,{status:404,headers});
 return Response.json({resource:BENCHMARK_RESOURCE,authorization_servers:[c.issuer],scopes_supported:[benchmarkScope(c)],bearer_methods_supported:["header"]},{headers});
}
