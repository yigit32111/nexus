import {DistributedCacheEnvelope} from "./distributed-cache-envelope.ts";
import {distributedRateConfig} from "./distributed-rate-gate.ts";
import {alpha4CanaryAccountAllowed} from "./alpha4-canary.ts";
import {renderCacheHost,renderCacheCommand,cacheEncryptionKey} from "./render-cache-redis.ts";
type Env=Record<string,string|undefined>;
type RedisConfig={url:string;token:string};
const maxBody=16384;
function cacheConfig(env:Env,namespace:"response"|"research"):{redis?:RedisConfig;host?:string;codec:DistributedCacheEnvelope}|null{
 if((namespace==="research"?env.NEXUS_DISTRIBUTED_RESEARCH_CACHE_ENABLED:env.NEXUS_DISTRIBUTED_CACHE_ENABLED)!=="true"||!cacheEncryptionKey(env))return null;
 if(env.NEXUS_RENDER_CACHE_REDIS_URL){
  const host=renderCacheHost(env);if(!host)return null;
  try{return {host,codec:new DistributedCacheEnvelope(cacheEncryptionKey(env)!,namespace)};}catch{return null;}
 }
 const redis=distributedRateConfig({UPSTASH_REDIS_REST_URL:env.NEXUS_CACHE_REDIS_REST_URL,UPSTASH_REDIS_REST_TOKEN:env.NEXUS_CACHE_REDIS_REST_TOKEN});
 // Keep eviction-prone cache storage separate from security-critical rate counters.
 if(!redis||redis.url===distributedRateConfig(env)?.url)return null;
 try{return {redis,codec:new DistributedCacheEnvelope(env.NEXUS_CACHE_ENCRYPTION_KEY,namespace)};}catch{return null;}
}
async function readBounded(response:Response){
 if(!response.body)return undefined;
 const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
 let size=0,result="";
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)return JSON.parse(result+decoder.decode());
   size+=value.byteLength;
   if(size>maxBody){await reader.cancel().catch(()=>{});return undefined;}
   result+=decoder.decode(value,{stream:true});
  }
 }finally{reader.releaseLock();}
}
export function distributedResponseCache(env:Env,account:string,digest:string,signal:AbortSignal,fetcher:typeof fetch=fetch,namespace:"response"|"research"="response"){
 const config=cacheConfig(env,namespace);
 const key=config?.codec.keyFor(account,digest);
 if(!config||!key||(config.host&&!alpha4CanaryAccountAllowed(env,account)))return undefined;
 async function command(args:string[]):Promise<unknown>{
  if(signal.aborted)return undefined;
  if(config!.host)return renderCacheCommand(config!.host,args,signal);
  try{
   const res=await fetcher(config!.redis!.url,{method:"POST",headers:{Authorization:"Bearer "+config!.redis!.token,"Content-Type":"application/json"},body:JSON.stringify(args),cache:"no-store",redirect:"error",signal:AbortSignal.any([signal,AbortSignal.timeout(500)])});
   if(!res.ok){await res.body?.cancel().catch(()=>{});return undefined;}
   const body=await readBounded(res);
   if(signal.aborted||!body||typeof body!=="object"||Array.isArray(body)||Object.keys(body).length!==1)return undefined;
   return body.result;
  }catch{return undefined;}
 }
 return {
  async get(){return config.codec.open(key,await command(["GET",key]));},
  async put(reply:string){
   try{
    const sealed=config.codec.seal(key,reply);
    if(!sealed)return false;
    return await command(["SET",key,sealed,"PX","120000"])==="OK";
   }catch{return false;}
  },
 };
}
