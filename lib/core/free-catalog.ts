import {supportsTextChat} from "./chat-capability.ts";
import {parsePrice,type CatalogModel} from "./model-policy.ts";
export const OPENROUTER_BASE="https://openrouter.ai/api/v1";
export function validProviderBase(value:unknown):boolean{
 return typeof value==="string"&&value.replace(/\/+$/,"")===OPENROUTER_BASE;
}
export type FreeCatalogModel=CatalogModel&{name:string};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const strings=(v:unknown):string[]=>Array.isArray(v)?v.filter((x):x is string=>typeof x==="string"):[];
export function parseFreeCatalog(payload:unknown,now=Date.now(),includeZeroPriced=false):FreeCatalogModel[]{
 if(!record(payload)||!Array.isArray(payload.data))throw new Error("CORE_CATALOG");
 const result:FreeCatalogModel[]=[];
 const seen=new Set<string>();
 for(const m of payload.data.slice(0,10000)){
  if(!record(m)||typeof m.id!=="string"||m.id.length>180||(!includeZeroPriced&&!m.id.endsWith(":free"))||m.id.startsWith("openrouter/")||m.active===false||seen.has(m.id)||! /^[a-z0-9._-]+\/[a-z0-9._-]+(?::[a-z0-9._-]+)?$/i.test(m.id))continue;
  if(!record(m.architecture)||!supportsTextChat(m.id,m.architecture))continue;
  if(!record(m.pricing)||parsePrice(m.pricing.prompt)!==0||parsePrice(m.pricing.completion)!==0)continue;
  // Fail closed for nonzero or unknown additional pricing fields (including tools/reasoning).
  if(Object.values(m.pricing).some(v=>parsePrice(v)!==0))continue;
  // Expired catalog entries can still appear in cached metadata.
  if(m.expiration_date!==null&&m.expiration_date!==undefined){
   if(typeof m.expiration_date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(m.expiration_date))continue;
   const expiry=Date.parse(m.expiration_date+"T00:00:00Z");
   if(!Number.isFinite(expiry)||new Date(expiry).toISOString().slice(0,10)!==m.expiration_date||expiry<=now)continue;
  }
  const context=Number(m.context_length);
  if(!Number.isSafeInteger(context)||context<4096)continue;
  seen.add(m.id);
  result.push({created:typeof m.created==="number"&&Number.isFinite(m.created)?m.created:0,description:typeof m.description==="string"?m.description.slice(0,600):"",id:m.id,name:typeof m.name==="string"?m.name.slice(0,180):m.id,context,maxCompletionTokens:record(m.top_provider)&&typeof m.top_provider.max_completion_tokens==="number"&&Number.isSafeInteger(m.top_provider.max_completion_tokens)&&m.top_provider.max_completion_tokens>0?m.top_provider.max_completion_tokens:undefined,vision:strings(m.architecture.input_modalities).includes("image"),prompt:0,completion:0,request:0,image:0,supported:strings(m.supported_parameters)});
 }
 return result;
}

/** The staging acceptance suite requires an explicit :free variant in addition
 * to zero verified prices. Production retains its existing catalog policy. */
export function includeUnlabelledZeroPriceModels(env:Record<string,string|undefined>):boolean{
 return env.NEXUS_EXPLICIT_FREE_CATALOG_ONLY!=="true";
}
