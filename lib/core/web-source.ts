export type WebSource = {title:string;url:string;excerpt?:string;publisherHost?:string;publishedAt?:string;coverage?:string};
export function safeResearchUrl(raw:unknown):string|null{
 if(typeof raw!=="string"||raw.length>600)return null;
 try{
  const u=new URL(raw);
  if(u.protocol!=="https:"||u.username||u.password||u.port||!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname)||/\.(?:local|internal|localhost|test|invalid|onion)$/i.test(u.hostname))return null;
  u.hash="";return u.href;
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
export function sanitizeWebSources(value:unknown):WebSource[]{
 if(!Array.isArray(value))return [];
 const seen=new Set<string>();
 return value.slice(0,6).flatMap(row=>{
  const url=safeResearchUrl(row?.url);
  if(!url||seen.has(url)||typeof row?.title!=="string"||!row.title.trim())return [];
  seen.add(url);
  const clipped=(v:unknown,n:number)=>typeof v==="string"?v.slice(0,n):undefined;
  return [{title:row.title.slice(0,180),url,excerpt:clipped(row.excerpt,1000),publisherHost:researchPublisherHost(url,row.publisherHost),publishedAt:clipped(row.publishedAt,32),coverage:clipped(row.coverage,100)}];
 });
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
