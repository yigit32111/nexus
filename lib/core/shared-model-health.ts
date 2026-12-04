import {createHmac,timingSafeEqual} from "node:crypto";
import {distributedRateConfig} from "./distributed-rate-gate.ts";
import {renderCacheHost,renderCacheCommand,cacheEncryptionKey} from "./render-cache-redis.ts";
type Env=Record<string,string|undefined>;
export type HealthRow={model_id:string;latency_ms:number;failure_rate:number;samples:number;updated_at:string};
const ttl=30000,maxBytes=65536;
const modelId=/^[a-z0-9._-]+\/[a-z0-9._:-]+$/i;
export function sanitizeHealthRows(value:unknown,now=Date.now()):HealthRow[]|undefined{
 if(!Array.isArray(value)||value.length>200||!Number.isSafeInteger(now))return undefined;
 const rows:HealthRow[]=[],seen=new Set<string>();
 for(const r of value){
  if(!r||typeof r.model_id!=="string"||r.model_id.length>180||!modelId.test(r.model_id)||seen.has(r.model_id)||
   typeof r.latency_ms!=="number"||!Number.isFinite(r.latency_ms)||r.latency_ms<0||r.latency_ms>120000||
   typeof r.failure_rate!=="number"||!Number.isFinite(r.failure_rate)||r.failure_rate<0||r.failure_rate>1||
   !Number.isSafeInteger(r.samples)||r.samples<1||typeof r.updated_at!=="string"||r.updated_at.length>40)continue;
  const age=now-Date.parse(r.updated_at);
  if(!Number.isFinite(age)||age<0||age>=86400000)continue;
  seen.add(r.model_id);
  rows.push({model_id:r.model_id,latency_ms:r.latency_ms,failure_rate:r.failure_rate,samples:r.samples,updated_at:r.updated_at});
 }
 return rows;
}
export function sharedHealthSnapshot(env:Env,fetcher:typeof fetch=fetch){
 if(env.NEXUS_DISTRIBUTED_HEALTH_ENABLED!=="true"||! /^[a-f0-9]{64}$/i.test(cacheEncryptionKey(env)||""))return undefined;
 const config=distributedRateConfig({UPSTASH_REDIS_REST_URL:env.NEXUS_CACHE_REDIS_REST_URL,UPSTASH_REDIS_REST_TOKEN:env.NEXUS_CACHE_REDIS_REST_TOKEN});
 const host=renderCacheHost(env);
 if(env.NEXUS_RENDER_CACHE_REDIS_URL?!host:!config)return undefined;
 try{if(!host&&env.UPSTASH_REDIS_REST_URL&&new URL(env.UPSTASH_REDIS_REST_URL).origin===config!.url)return undefined;}catch{return undefined;}
 const signing=createHmac("sha256",Buffer.from(cacheEncryptionKey(env)!,"hex")).update("nexus:health:signing:v1").digest();
 const key="nexus:health:v1:"+createHmac("sha256",signing).update("snapshot").digest("hex");
 const sign=(payload:string)=>createHmac("sha256",signing).update(payload).digest("hex");
 async function command(args:string[]):Promise<unknown>{
  if(host)return renderCacheCommand(host,args,AbortSignal.timeout(500));
  try{
   const response=await fetcher(config!.url,{method:"POST",headers:{Authorization:"Bearer "+config!.token,"Content-Type":"application/json"},body:JSON.stringify(args),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(500)});
   if(!response.ok||!response.body){await response.body?.cancel().catch(()=>{});return undefined;}
   const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
   let total=0,text="";
   try{
    while(true){
     const {done,value}=await reader.read();
     if(done)break;
     total+=value.byteLength;
     if(total>maxBytes){await reader.cancel().catch(()=>{});return undefined;}
     text+=decoder.decode(value,{stream:true});
    }
    const parsed=JSON.parse(text+decoder.decode());
    return parsed&&typeof parsed==="object"&&!Array.isArray(parsed)&&Object.keys(parsed).length===1?parsed.result:undefined;
   }finally{reader.releaseLock();}
  }catch{return undefined;}
 }
 return {
  async get(now=Date.now()){
   const raw=await command(["GET",key]);
   if(typeof raw!=="string"||Buffer.byteLength(raw)>maxBytes)return undefined;
   try{
    const envelope=JSON.parse(raw);
    if(!envelope||Object.keys(envelope).length!==2||typeof envelope.payload!=="string"||typeof envelope.mac!=="string"||!/^[a-f0-9]{64}$/.test(envelope.mac))return undefined;
    if(!timingSafeEqual(Buffer.from(envelope.mac,"hex"),Buffer.from(sign(envelope.payload),"hex")))return undefined;
    const value=JSON.parse(envelope.payload);
    if(!value||!Number.isSafeInteger(value.created)||value.created>now||now-value.created>=ttl)return undefined;
    const rows=sanitizeHealthRows(value.rows,now);
    return rows?.length?{rows,created:value.created}:undefined;
   }catch{return undefined;}
  },
  async put(rows:unknown,created=Date.now()){
   const valid=sanitizeHealthRows(rows,created);
   if(!valid?.length)return false;
   const payload=JSON.stringify({created,rows:valid});
   const envelope=JSON.stringify({payload,mac:sign(payload)});
   // Bound the serialized REST response too; no stale writer extends a live snapshot.
   if(Buffer.byteLength(JSON.stringify({result:envelope}))>maxBytes)return false;
   return await command(["SET",key,envelope,"PX",String(ttl),"NX"])==="OK";
  },
 };
}
