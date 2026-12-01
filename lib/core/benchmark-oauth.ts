import "server-only";
import {developerAuthConfig,verifyDeveloperBearer,type DeveloperAuthConfig} from "./developer-auth";
export const BENCHMARK_RESOURCE="https://nexus-ifn5.onrender.com/api/model-benchmark-mcp";
export const BENCHMARK_RESOURCE_METADATA="https://nexus-ifn5.onrender.com/.well-known/oauth-protected-resource/api/model-benchmark-mcp";
export const BENCHMARK_SCOPE="nexus:benchmark";
export function benchmarkOAuthConfig(){
 if(process.env.NEXUS_MODEL_BENCHMARK_MCP_ENABLED!=="true")return null;
 return developerAuthConfig(process.env);
}
export function benchmarkScope(c:DeveloperAuthConfig){return c.mode==="workos"?"openid":BENCHMARK_SCOPE;}
export function verifyBenchmarkBearer(header:string|null,c:DeveloperAuthConfig,signal:AbortSignal){
 return verifyDeveloperBearer(header,c,signal,fetch,BENCHMARK_RESOURCE,benchmarkScope(c));
}
