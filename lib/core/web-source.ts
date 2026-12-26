import {boundedEvidencePrefix} from "./evidence-boundaries.ts";
export type WebSource = {title:string;url:string;excerpt?:string;publisherHost?:string;publishedAt?:string;coverage?:string};
// At most 600 logical UTF-16 units and 5400 encoded units (9 per BMP character).
// Check both input and serialized href, including IDNA expansion.
function fitsUrl(value:string){
 if(value.length<=600)return true;
 if(value.length>5400)return false;
 try{return value.replace(/(?:%[8-9a-f][0-9a-f])+/gi,part=>decodeURIComponent(part)).length<=600;}
 catch{return false;}
}
export function safeResearchUrl(raw:unknown):string|null{
 if(typeof raw!=="string"||!fitsUrl(raw))return null;
 try{
  const u=new URL(raw);
  if(u.protocol!=="https:"||u.username||u.password||u.port||!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname)||/\.(?:local|internal|localhost|test|invalid|onion)$/i.test(u.hostname))return null;
  u.hash="";return fitsUrl(u.href)?u.href:null;
 }catch{return null}
}
/** Aggregator links may carry a publisher label, not a verified origin. */
export function researchPublisherHost(url:string,reported:unknown):string{
 const parsed=new URL(url);
 if(parsed.hostname==="news.google.com"&&/^\/rss\/articles\/[A-Za-z0-9_-]+$/.test(parsed.pathname)&&typeof reported==="string"&&reported.length<=120&&/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(reported)){
  const publisher=safeResearchUrl("https://"+reported+"/");
  if(publisher)return new URL(publisher).hostname;
 }
 return parsed.hostname;
}
export function researchTitle(value:unknown){
 if(typeof value!=="string")return "";
 const title=value.slice(0,4096).replace(/[\p{Cf}\p{Cc}\s]+/gu," ").trim().slice(0,180).trimEnd();
 return /[^\s\p{M}\p{Default_Ignorable_Code_Point}]/u.test(title)?title:"";
}
export function sanitizeWebSources(value:unknown):WebSource[]{
 if(!Array.isArray(value))return [];
 const seen=new Set<string>();
 return value.slice(0,40).flatMap(row=>{
  const url=safeResearchUrl(row?.url);
  const key=url&&researchUrlKey(url);
  if(!url||!key||seen.has(key)||typeof row.title!=="string")return [];
  const title=researchTitle(row.title);
  if(!title)return [];
  seen.add(key);
  const clipped=(v:unknown,n:number)=>typeof v==="string"?v.slice(0,n):undefined;
  return [{title,url,excerpt:typeof row.excerpt==="string"?boundedEvidencePrefix(row.excerpt,1000):undefined,publisherHost:researchPublisherHost(url,row.publisherHost),publishedAt:clipped(row.publishedAt,32),coverage:clipped(row.coverage,100)}];
 }).slice(0,6);
}

/** Dedup only well-known tracking fields; preserve functional query parameters
 * and the displayed source URL. Do not fetch arbitrary external URLs. */
export function researchUrlKey(raw:unknown):string|null{
 const safe=safeResearchUrl(raw);if(!safe)return null;
 const url=new URL(safe);
 for(const key of [...url.searchParams.keys()]){
  if(/^utm_[a-z0-9_]+$/i.test(key)||/^(?:gclid|fbclid|msclkid|dclid|mc_cid|mc_eid)$/i.test(key))url.searchParams.delete(key);
 }
 url.searchParams.sort();
 return url.href;
}
