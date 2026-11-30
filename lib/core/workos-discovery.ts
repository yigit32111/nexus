import {developerAuthConfig} from "./developer-auth.ts";

/** Forward only verified, public discovery metadata from the configured WorkOS issuer.
 * Never forward cookies, tokens or client-provided URLs. Never invent capabilities.
 */
export async function workosDiscovery(env:Record<string,string|undefined>,fetcher:typeof fetch=fetch):Promise<{status:number;metadata?:Record<string,unknown>}>{
 const config=developerAuthConfig(env);
 if(!config||config.mode!=="workos")return {status:404};
 try{
  const issuer=config.issuer;
  const response=await fetcher(issuer+"/.well-known/oauth-authorization-server",{headers:{Accept:"application/json"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000)});
  if(!response.ok||!response.body||!response.headers.get("content-type")?.includes("application/json"))return {status:502};
  const reader=response.body.getReader();let size=0;const chunks:Uint8Array[]=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>32768){await reader.cancel();return {status:502};}chunks.push(value);}}finally{reader.releaseLock();}
  const raw:unknown=JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return {status:502};
  const m=raw as Record<string,unknown>;
  if(m.issuer!==issuer||m.authorization_endpoint!==issuer+"/oauth2/authorize"||m.token_endpoint!==issuer+"/oauth2/token"||!Array.isArray(m.code_challenge_methods_supported)||!m.code_challenge_methods_supported.includes("S256"))return {status:502};
  // Keep only recognized discovery fields. Optional URL fields must remain on the same issuer.
  const metadata:Record<string,unknown>={issuer,authorization_endpoint:m.authorization_endpoint,token_endpoint:m.token_endpoint};
  for(const key of ["jwks_uri","registration_endpoint","introspection_endpoint","revocation_endpoint","userinfo_endpoint"]){
   const value=m[key];if(typeof value==="string"){const u=new URL(value);if(u.origin===issuer&&!u.username&&!u.password&&!u.hash&&!u.search)metadata[key]=value;}
  }
  for(const key of ["scopes_supported","response_types_supported","response_modes_supported","grant_types_supported","code_challenge_methods_supported","token_endpoint_auth_methods_supported","revocation_endpoint_auth_methods_supported"]){
   const value=m[key];if(Array.isArray(value)&&value.every(v=>typeof v==="string"))metadata[key]=value;
  }
  for(const key of ["client_id_metadata_document_supported","authorization_response_iss_parameter_supported"]){
   if(typeof m[key]==="boolean")metadata[key]=m[key];
  }
  return {status:200,metadata};
 }catch{return {status:502};}
}
