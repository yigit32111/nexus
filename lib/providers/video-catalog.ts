/** Normalized public capabilities only. Prices are SKU metadata, not a quote. */
export type VideoModel={id:string;name:string;durations:number[];ratios:string[];resolutions:string[];audio:boolean;pricingSkus:Record<string,string>};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const idPattern=/^[a-z0-9._-]+\/[a-z0-9._-]+(?::[a-z0-9._-]+)?$/i;
const knownRatios=new Set(["16:9","9:16","1:1","4:3","3:4","21:9","3:2","2:3","9:21"]);
const knownResolution=new Set(["360p","480p","540p","720p","768p","1080p","1440p","2160p","1K","2K","4k","4K"]);
function list(v:unknown,allowed:Set<string>){return Array.isArray(v)?[...new Set(v.filter((s):s is string=>typeof s==="string"&&allowed.has(s)))]:[];}
export function parseVideoCatalog(payload:unknown):VideoModel[]{
 if(!obj(payload)||!Array.isArray(payload.data))throw Error("VIDEO_CATALOG");
 const result:VideoModel[]=[],seen=new Set<string>();
 for(const m of payload.data.slice(0,500)){
  if(!obj(m)||typeof m.id!=="string"||m.id.length>180||!idPattern.test(m.id)||seen.has(m.id)||m.active===false)continue;
  const durations=Array.isArray(m.supported_durations)?[...new Set(m.supported_durations.filter((n):n is number=>typeof n==="number"&&Number.isInteger(n)&&n>=1&&n<=120))].sort((a,b)=>a-b):[];
  const ratios=list(m.supported_aspect_ratios,knownRatios),resolutions=list(m.supported_resolutions,knownResolution);
  if(!durations.length||!ratios.length||!resolutions.length)continue;
  const pricingSkus:Record<string,string>=Object.fromEntries(obj(m.pricing_skus)?Object.entries(m.pricing_skus).slice(0,50).filter(([k,v])=>/^[a-z0-9_.:-]{1,90}$/i.test(k)&&!["__proto__","constructor","prototype"].includes(k)&&typeof v==="string"&&/^\d{1,8}(?:\.\d{1,12})?$/.test(v)) as [string,string][]:[]);
  seen.add(m.id);
  result.push({id:m.id,name:typeof m.name==="string"&&m.name.trim()?m.name.slice(0,100):m.id,durations,ratios,resolutions,audio:m.generate_audio===true,pricingSkus});
 }
 return result;
}
/** Validate the documented provider request locally. Does not dispatch or reserve credits. */
export function buildVideoRequest(value:unknown,models:readonly VideoModel[]){
 if(!obj(value)||typeof value.model!=="string"||typeof value.prompt!=="string"||!value.prompt.trim()||value.prompt.length>2000)return null;
 const m=models.find(x=>x.id===value.model);
 if(!m||typeof value.duration!=="number"||!m.durations.includes(value.duration)||typeof value.aspect_ratio!=="string"||!m.ratios.includes(value.aspect_ratio)||typeof value.resolution!=="string"||!m.resolutions.includes(value.resolution)||typeof value.generate_audio!=="boolean"||value.generate_audio&&!m.audio)return null;
 return {model:m.id,prompt:value.prompt.trim(),duration:value.duration,aspect_ratio:value.aspect_ratio,resolution:value.resolution,generate_audio:value.generate_audio};
}
export function parseVideoJob(payload:unknown){
 if(!obj(payload)||typeof payload.id!=="string"||!/^[-a-z0-9_]{1,180}$/i.test(payload.id)||typeof payload.status!=="string"||!["pending","processing","in_progress","queued","running","completed","failed","cancelled","expired"].includes(payload.status))return null;
 // Never use arbitrary provider polling/download URLs or expose provider errors.
 return {id:payload.id,status:payload.status};
}
