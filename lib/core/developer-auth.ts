/** Resource-server validation for an independently configured OAuth 2.1 provider.
 * No Supabase session token, owner password, API key or service role key is accepted here.
 * The external issuer must support authenticated RFC 7662 introspection and resource-bound tokens.
 */
export const DEVELOPER_RESOURCE="https://nexus-ifn5.onrender.com/api/developer-mcp";
export const DEVELOPER_SCOPE="nexus:diagnostics";
export const RESOURCE_METADATA="https://nexus-ifn5.onrender.com/.well-known/oauth-protected-resource/api/developer-mcp";
export type DeveloperAuthConfig={issuer:string;introspection:string;introspectionId:string;introspectionSecret:string;clientId:string;subject:string};
const secureUrl=(s:string)=>{try{const u=new URL(s);return u.protocol==="https:"&&!u.username&&!u.password&&!u.search&&!u.hash&&u.hostname.includes(".")&&!/^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(u.hostname)&&!u.port;}catch{return false;}};
export function developerAuthConfig(env:Record<string,string|undefined>):DeveloperAuthConfig|null{
 if(env.NEXUS_DEVELOPER_MCP_ENABLED!=="true")return null;
 const issuer=env.NEXUS_DEV_OAUTH_ISSUER??"",introspection=env.NEXUS_DEV_OAUTH_INTROSPECTION_URL??"",introspectionId=env.NEXUS_DEV_OAUTH_INTROSPECTION_ID??"",introspectionSecret=env.NEXUS_DEV_OAUTH_INTROSPECTION_SECRET??"",clientId=env.NEXUS_DEV_OAUTH_CLIENT_ID??"",subject=env.NEXUS_DEV_OAUTH_SUBJECT??"";
 if(!secureUrl(issuer)||!secureUrl(introspection)||new URL(issuer).origin!==new URL(introspection).origin||issuer.endsWith("/")||!introspectionId||!introspectionSecret||!clientId||!subject)return null;
 return {issuer,introspection,introspectionId,introspectionSecret,clientId,subject};
}
export function validIntrospection(raw:unknown,c:DeveloperAuthConfig,now=Math.floor(Date.now()/1000)){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return false;
 const v=raw as Record<string,unknown>;
 const audiences=typeof v.aud==="string"?[v.aud]:Array.isArray(v.aud)?v.aud:[];
 // Require an exact, exclusive resource audience and the independently pinned user/client.
 return v.active===true&&v.iss===c.issuer&&v.sub===c.subject&&v.client_id===c.clientId&&audiences.length===1&&audiences[0]===DEVELOPER_RESOURCE&&typeof v.scope==="string"&&v.scope.split(/\s+/).includes(DEVELOPER_SCOPE)&&typeof v.exp==="number"&&Number.isSafeInteger(v.exp)&&v.exp>now&&v.exp<=now+3600&&(v.nbf===undefined||(typeof v.nbf==="number"&&Number.isSafeInteger(v.nbf)&&v.nbf<=now))&&(v.token_type===undefined||(typeof v.token_type==="string"&&v.token_type.toLowerCase()==="bearer"));
}
export async function verifyDeveloperBearer(header:string|null,c:DeveloperAuthConfig,signal:AbortSignal,fetcher=fetch){
 const token=header?.match(/^Bearer ([A-Za-z0-9._~+\/=-]{20,8192})$/i)?.[1];
 if(!token)return false;
 try{
  const form=new URLSearchParams({token,token_type_hint:"access_token"});
  const auth=Buffer.from(encodeURIComponent(c.introspectionId)+":"+encodeURIComponent(c.introspectionSecret)).toString("base64");
  const r=await fetcher(c.introspection,{method:"POST",headers:{Authorization:"Basic "+auth,"Content-Type":"application/x-www-form-urlencoded",Accept:"application/json"},body:form,cache:"no-store",redirect:"error",signal:AbortSignal.any([signal,AbortSignal.timeout(5000)])});
  if(!r.ok||!r.body)return false;
  // Bound the response without logging credentials or provider payload.
  const reader=r.body.getReader();let bytes=0;const parts:Uint8Array[]=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>16384){await reader.cancel();return false;}parts.push(value);}}finally{reader.releaseLock();}
  return validIntrospection(JSON.parse(Buffer.concat(parts).toString("utf8")),c);
 }catch{return false;}
}
