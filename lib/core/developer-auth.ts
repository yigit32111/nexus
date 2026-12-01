import {createPublicKey,verify} from "node:crypto";
/** Resource-server validation for an independently configured OAuth 2.1 provider.
 * No Supabase session token, owner password, API key or service role key is accepted here.
 * Supports pinned Auth0 and WorkOS RS256 access tokens or RFC 7662 introspection. No ID tokens.
 */
export const DEVELOPER_RESOURCE="https://nexus-ifn5.onrender.com/api/developer-mcp";
export const DEVELOPER_SCOPE="nexus:diagnostics";
export const RESOURCE_METADATA="https://nexus-ifn5.onrender.com/.well-known/oauth-protected-resource/api/developer-mcp";
type IntrospectionConfig={mode:"introspection";issuer:string;introspection:string;introspectionId:string;introspectionSecret:string;clientId:string;subject:string};
type Auth0Config={mode:"auth0";issuer:string;clientId:string;subject:string};
type WorkOSConfig={mode:"workos";issuer:string;clientId:string;subject:string};
export type DeveloperAuthConfig=IntrospectionConfig|Auth0Config|WorkOSConfig;
export const WORKOS_CLIENT_ID="https://chatgpt.com/oauth/client.json";
export function developerOAuthScope(config:DeveloperAuthConfig){return config.mode==="workos"?"openid":DEVELOPER_SCOPE;}
const secureUrl=(s:string)=>{try{const u=new URL(s);return u.protocol==="https:"&&!u.username&&!u.password&&!u.search&&!u.hash&&u.hostname.includes(".")&&!/^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(u.hostname)&&!u.port;}catch{return false;}};
export function developerAuthConfig(env:Record<string,string|undefined>):DeveloperAuthConfig|null{
 if(env.NEXUS_DEVELOPER_MCP_ENABLED!=="true")return null;
 if(env.NEXUS_DEV_OAUTH_MODE==="workos"){
  const domain=env.NEXUS_DEV_WORKOS_DOMAIN??"",subject=env.NEXUS_DEV_WORKOS_SUBJECT??"";
  // Managed AuthKit environment, exact WorkOS user and the documented stable ChatGPT CIMD identity.
  if(!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.authkit\.app$/.test(domain)||!/^user_[A-Za-z0-9]{10,64}$/.test(subject))return null;
  return {mode:"workos",issuer:"https://"+domain,clientId:WORKOS_CLIENT_ID,subject};
 }
 if(env.NEXUS_DEV_OAUTH_MODE==="auth0"){
  const domain=env.NEXUS_DEV_AUTH0_DOMAIN??"",clientId=env.NEXUS_DEV_OAUTH_CLIENT_ID??"",subject=env.NEXUS_DEV_OAUTH_SUBJECT??"";
  if(!/^[a-z0-9][a-z0-9.-]*\.auth0\.com$/.test(domain)||domain.includes("..")||! /^[A-Za-z0-9_-]{8,128}$/.test(clientId)||!subject||subject.length>256||subject.endsWith("@clients"))return null;
  return {mode:"auth0",issuer:"https://"+domain+"/",clientId,subject};
 }
 if(env.NEXUS_DEV_OAUTH_MODE&&env.NEXUS_DEV_OAUTH_MODE!=="introspection")return null;
 const issuer=env.NEXUS_DEV_OAUTH_ISSUER??"",introspection=env.NEXUS_DEV_OAUTH_INTROSPECTION_URL??"",introspectionId=env.NEXUS_DEV_OAUTH_INTROSPECTION_ID??"",introspectionSecret=env.NEXUS_DEV_OAUTH_INTROSPECTION_SECRET??"",clientId=env.NEXUS_DEV_OAUTH_CLIENT_ID??"",subject=env.NEXUS_DEV_OAUTH_SUBJECT??"";
 if(!secureUrl(issuer)||!secureUrl(introspection)||new URL(issuer).origin!==new URL(introspection).origin||issuer.endsWith("/")||!introspectionId||!introspectionSecret||!clientId||!subject)return null;
 return {mode:"introspection",issuer,introspection,introspectionId,introspectionSecret,clientId,subject};
}
export function validIntrospection(raw:unknown,c:IntrospectionConfig,now=Math.floor(Date.now()/1000),resource=DEVELOPER_RESOURCE,scope=DEVELOPER_SCOPE){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return false;
 const v=raw as Record<string,unknown>;
 const audiences=typeof v.aud==="string"?[v.aud]:Array.isArray(v.aud)?v.aud:[];
 // Require an exact, exclusive resource audience and the independently pinned user/client.
 return v.active===true&&v.iss===c.issuer&&v.sub===c.subject&&v.client_id===c.clientId&&audiences.length===1&&audiences[0]===resource&&typeof v.scope==="string"&&v.scope.split(/\s+/).includes(scope)&&typeof v.exp==="number"&&Number.isSafeInteger(v.exp)&&v.exp>now&&v.exp<=now+3600&&(v.nbf===undefined||(typeof v.nbf==="number"&&Number.isSafeInteger(v.nbf)&&v.nbf<=now))&&(v.token_type===undefined||(typeof v.token_type==="string"&&v.token_type.toLowerCase()==="bearer"));
}
export async function verifyDeveloperBearer(header:string|null,c:DeveloperAuthConfig,signal:AbortSignal,fetcher=fetch,resource=DEVELOPER_RESOURCE,scope=DEVELOPER_SCOPE){
 const token=header?.match(/^Bearer ([A-Za-z0-9._~+\/=-]{20,8192})$/i)?.[1];
 if(!token)return false;
 if(c.mode!=="introspection")return verifySignedAccessToken(token,c,signal,fetcher,resource,scope);
 try{
  const form=new URLSearchParams({token,token_type_hint:"access_token"});
  const auth=Buffer.from(encodeURIComponent(c.introspectionId)+":"+encodeURIComponent(c.introspectionSecret)).toString("base64");
  const r=await fetcher(c.introspection,{method:"POST",headers:{Authorization:"Basic "+auth,"Content-Type":"application/x-www-form-urlencoded",Accept:"application/json"},body:form,cache:"no-store",redirect:"error",signal:AbortSignal.any([signal,AbortSignal.timeout(5000)])});
  if(!r.ok||!r.body)return false;
  // Bound the response without logging credentials or provider payload.
  const reader=r.body.getReader();let bytes=0;const parts:Uint8Array[]=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>16384){await reader.cancel();return false;}parts.push(value);}}finally{reader.releaseLock();}
  return validIntrospection(JSON.parse(Buffer.concat(parts).toString("utf8")),c,Math.floor(Date.now()/1000),resource,scope);
 }catch{return false;}
}

const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
function jwtPart(part:string):Buffer{
 if(!/^[A-Za-z0-9_-]+$/.test(part))throw Error("invalid_jwt");
 const b=Buffer.from(part,"base64url");
 if(b.toString("base64url")!==part)throw Error("invalid_jwt");
 return b;
}
export function validAuth0Claims(raw:unknown,c:Auth0Config,now=Math.floor(Date.now()/1000),resource=DEVELOPER_RESOURCE,scope=DEVELOPER_SCOPE){
 if(!record(raw))return false;
 const v=raw;
 const aud=typeof v.aud==="string"?[v.aud]:Array.isArray(v.aud)?v.aud:[];
 const client=v.azp??v.client_id;
 return v.iss===c.issuer&&v.sub===c.subject&&client===c.clientId&&(v.azp===undefined||v.azp===c.clientId)&&(v.client_id===undefined||v.client_id===c.clientId)&&
 aud.length===1&&aud[0]===resource&&typeof v.scope==="string"&&v.scope.split(/\s+/).includes(scope)&&
 typeof v.iat==="number"&&Number.isSafeInteger(v.iat)&&v.iat>0&&v.iat<=now+30&&typeof v.exp==="number"&&Number.isSafeInteger(v.exp)&&v.exp>now&&v.exp>v.iat&&v.exp-v.iat<=3600&&
 (v.nbf===undefined||(typeof v.nbf==="number"&&Number.isSafeInteger(v.nbf)&&v.nbf<=now))&&v.gty!=="client-credentials"&&v.gty!=="client_credentials";
}
export function validWorkOSClaims(raw:unknown,c:WorkOSConfig,now=Math.floor(Date.now()/1000),resource=DEVELOPER_RESOURCE){
 if(!record(raw))return false;
 const v=raw;
 const aud=typeof v.aud==="string"?[v.aud]:Array.isArray(v.aud)?v.aud:[];
 // openid identifies the consented caller, not permission to execute tests.
 // The owner-only time-bounded database grant remains the execution authorization.
 return v.iss===c.issuer&&v.sub===c.subject&&v.client_id===c.clientId&&
 aud.length===1&&aud[0]===resource&&typeof v.scope==="string"&&v.scope.split(/\s+/).includes("openid")&&
 typeof v.sid==="string"&&v.sid.length>0&&v.sid.length<=256&&typeof v.jti==="string"&&v.jti.length>0&&v.jti.length<=256&&v.act===undefined&&v.sub_profile!=="ai_agent"&&
 typeof v.iat==="number"&&Number.isSafeInteger(v.iat)&&v.iat>0&&v.iat<=now+30&&typeof v.exp==="number"&&Number.isSafeInteger(v.exp)&&v.exp>now&&v.exp>v.iat&&v.exp-v.iat<=3600&&
 (v.nbf===undefined||(typeof v.nbf==="number"&&Number.isSafeInteger(v.nbf)&&v.nbf<=now))&&v.gty!=="client-credentials"&&v.gty!=="client_credentials";
}
async function verifySignedAccessToken(token:string,c:Auth0Config|WorkOSConfig,signal:AbortSignal,fetcher:typeof fetch,resource:string,scope:string){
 const validate=(v:unknown)=>c.mode==="workos"?validWorkOSClaims(v,c,Math.floor(Date.now()/1000),resource):validAuth0Claims(v,c,Math.floor(Date.now()/1000),resource,scope);
 const jwks=c.mode==="workos"?c.issuer+"/oauth2/jwks":c.issuer+".well-known/jwks.json";
 try{
  const parts=token.split(".");
  if(parts.length!==3)return false;
  const h:unknown=JSON.parse(jwtPart(parts[0]).toString("utf8")),claims:unknown=JSON.parse(jwtPart(parts[1]).toString("utf8")),signature=jwtPart(parts[2]);
  if(!record(h)||h.alg!=="RS256"||typeof h.kid!=="string"||h.kid.length<1||h.kid.length>256||(h.typ!==undefined&&h.typ!=="JWT"&&h.typ!=="at+jwt")||h.crit!==undefined||h.jku!==undefined||h.jwk!==undefined||h.x5u!==undefined||h.b64!==undefined||!validate(claims))return false;
  // Fetch keys from the configured issuer only; never from a URL in a token.
  const r=await fetcher(jwks,{headers:{Accept:"application/json"},cache:"no-store",redirect:"error",signal:AbortSignal.any([signal,AbortSignal.timeout(5000)])});
  if(!r.ok||!r.body)return false;
  const reader=r.body.getReader();let bytes=0;const chunks:Uint8Array[]=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>65536){await reader.cancel();return false;}chunks.push(value);}}finally{reader.releaseLock();}
  const body:unknown=JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if(!record(body)||!Array.isArray(body.keys)||body.keys.length>32)return false;
  const matches=body.keys.filter((k:unknown)=>record(k)&&k.kid===h.kid);
  if(matches.length!==1)return false;
  const k=matches[0];
  if(k.kty!=="RSA"||(k.use!==undefined&&k.use!=="sig")||(k.alg!==undefined&&k.alg!=="RS256")||typeof k.n!=="string"||typeof k.e!=="string"||k.n.length>1024||k.e.length>12)return false;
  jwtPart(k.n);jwtPart(k.e);
  const key=createPublicKey({key:{kty:"RSA",n:k.n,e:k.e},format:"jwk"});
  const bits=key.asymmetricKeyDetails?.modulusLength??0;
  if(bits<2048||bits>4096||signature.length!==bits/8)return false;
  return verify("RSA-SHA256",Buffer.from(parts[0]+"."+parts[1]),key,signature)&&validate(claims);
 }catch{return false;}
}
