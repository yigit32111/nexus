import {createHmac} from "node:crypto";
import {FixedWindowRateGate} from "./fixed-window-rate-gate.ts";
import {fetchUntilHeaders} from "./provider-timeout.ts";
type Env=Record<string,string|undefined>;
type Decision="allowed"|"limited"|"unavailable";
type Config={url:string;token:string};
const accountId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** One atomic command, first-request fixed window, 35 requests / 60 seconds.
 * No increment on denied requests, and corrupted/no-expiry keys fail closed. */
const script=`
local value=redis.call('GET',KEYS[1])
if not value then
 redis.call('SET',KEYS[1],'1','PX',60000)
 return 1
end
local count=tonumber(value)
local ttl=redis.call('PTTL',KEYS[1])
if not count or count<1 or count~=math.floor(count) or ttl<0 or ttl>60000 then return -1 end
if count>=35 then return 0 end
redis.call('INCR',KEYS[1])
return 1
`;
export function distributedRateConfig(env:Env):Config|null{
 const token=env.UPSTASH_REDIS_REST_TOKEN;
 if(!token||token.length>4096||/\s/.test(token))return null;
 try{
  const u=new URL(env.UPSTASH_REDIS_REST_URL||"");
  if(u.protocol!=="https:"||! /^[a-z0-9-]+\.upstash\.io$/i.test(u.hostname)||u.username||u.password||u.port||u.search||u.hash||u.pathname!=="/")return null;
  return {url:u.origin,token};
 }catch{return null;}
}
async function smallBody(response:Response,signal:AbortSignal):Promise<string>{
 if(!response.body)return "";
 if(signal.aborted){void response.body.cancel().catch(()=>{});return "";}
 const reader=response.body.getReader();
 const decoder=new TextDecoder("utf-8",{fatal:true});
 const cancel=()=>{void reader.cancel().catch(()=>{});};
 let bytes=0,result="",finished=false;
 signal.addEventListener("abort",cancel,{once:true});
 try{
  if(signal.aborted)return "";
  while(true){
   const {done,value}=await reader.read();
   if(signal.aborted)return "";
   if(done){finished=true;return result+decoder.decode();}
   bytes+=value.byteLength;
   if(bytes>1024)return "";
   result+=decoder.decode(value,{stream:true});
  }
 }finally{
  signal.removeEventListener("abort",cancel);
  if(!finished)cancel();
  reader.releaseLock();
 }
}
export async function chatRateDecision(account:string,env:Env,local:FixedWindowRateGate,signal:AbortSignal,fetcher:typeof fetch=fetch):Promise<Decision>{
 if(!accountId.test(account)||signal.aborted)return "unavailable";
 if(env.NEXUS_DISTRIBUTED_RATE_ENABLED===undefined||env.NEXUS_DISTRIBUTED_RATE_ENABLED===""||env.NEXUS_DISTRIBUTED_RATE_ENABLED==="false"){
  return local.allow(account.toLowerCase())?"allowed":"limited";
 }
 if(env.NEXUS_DISTRIBUTED_RATE_ENABLED!=="true")return "unavailable";
 const config=distributedRateConfig(env);
 if(!config)return "unavailable";
 // No raw account ID or chat content leaves the service. Use a dedicated Redis
 // database and the same credential on all instances. Token rotation resets these short windows.
 const key="nexus:chat-rate:v1:"+createHmac("sha256",config.token).update(account.toLowerCase()).digest("hex");
 try{
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(1500)]);
  const response=await fetchUntilHeaders(attemptSignal=>fetcher(config.url,{method:"POST",headers:{"Authorization":"Bearer "+config.token,"Content-Type":"application/json"},body:JSON.stringify(["EVAL",script,1,key]),redirect:"error",cache:"no-store",signal:attemptSignal}),deadline,2500);
  if(deadline.aborted||!response.ok){void response.body?.cancel().catch(()=>{});return "unavailable";}
  const data=JSON.parse(await smallBody(response,deadline));
  if(deadline.aborted||!data||typeof data!=="object"||Array.isArray(data)||Object.keys(data).length!==1)return "unavailable";
  return data.result===1?"allowed":data.result===0?"limited":"unavailable";
 }catch{return "unavailable";}
}
