import {randomBytes,randomUUID} from "node:crypto";
import {pathToFileURL} from "node:url";
import {DistributedCacheEnvelope} from "../lib/core/distributed-cache-envelope.ts";
import {renderCacheHost,renderCacheCommand} from "../lib/core/render-cache-redis.ts";

export async function cacheReadiness(env,command=renderCacheCommand){
 const namespaces=[];
 if(env.NEXUS_DISTRIBUTED_CACHE_ENABLED==="true")namespaces.push("response");
 if(env.NEXUS_DISTRIBUTED_RESEARCH_CACHE_ENABLED==="true")namespaces.push("research");
 if(!namespaces.length||!env.NEXUS_RENDER_CACHE_REDIS_URL)return {status:"skipped",checks:[]};
 const host=renderCacheHost(env),secret=env.NEXUS_RENDER_CACHE_ENCRYPTION_KEY;
 if(!host||!secret||!/^[a-f0-9]{64}$/i.test(secret))return {status:"configuration_invalid",checks:[]};
 // No real user IDs, prompts, provider calls, persistent writes or credentials in output.
 // A unique synthetic key expires automatically using the same bounded transport as production.
 const checks=await Promise.all(namespaces.map(async namespace=>{
  try{
   const codec=new DistributedCacheEnvelope(secret,namespace);
   const key=codec.keyFor(randomUUID(),randomBytes(32).toString("hex"));
   const value="nexus-cache-readiness-"+randomBytes(16).toString("hex");
   const sealed=codec.seal(key,value);
   const signal=AbortSignal.timeout(1500);
   if(!key||!sealed||await command(host,["SET",key,sealed,"PX","120000"],signal)!=="OK")return {namespace,status:"write_failed"};
   const raw=await command(host,["GET",key],signal);
   return {namespace,status:codec.open(key,raw)===value?"passed":"read_failed"};
  }catch{return {namespace,status:"unavailable"};}
 }));
 return {status:checks.every(x=>x.status==="passed")?"passed":"degraded",checks};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const result=await cacheReadiness(process.env);
  console.log("NEXUS cache readiness "+JSON.stringify(result));
 }catch{console.log('NEXUS cache readiness {"status":"unavailable","checks":[]}');}
}
