export type WebSource = {title:string;url:string;excerpt?:string;publisherHost?:string;publishedAt?:string;coverage?:string};
export function safeResearchUrl(raw:unknown):string|null{
 if(typeof raw!=="string"||raw.length>600)return null;
 try{
  const u=new URL(raw);
  if(u.protocol!=="https:"||u.username||u.password||u.port||!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname)||/\.(?:local|internal|localhost|test|invalid|onion)$/i.test(u.hostname))return null;
  u.hash="";return u.href;
 }catch{return null}
}
export function sanitizeWebSources(value:unknown):WebSource[]{
 if(!Array.isArray(value))return [];
 const seen=new Set<string>();
 return value.slice(0,6).flatMap(row=>{
  const url=safeResearchUrl(row?.url);
  if(!url||seen.has(url)||typeof row?.title!=="string"||!row.title.trim())return [];
  seen.add(url);
  const clipped=(v:unknown,n:number)=>typeof v==="string"?v.slice(0,n):undefined;
  return [{title:row.title.slice(0,180),url,excerpt:clipped(row.excerpt,1000),publisherHost:clipped(row.publisherHost,120),publishedAt:clipped(row.publishedAt,32),coverage:clipped(row.coverage,100)}];
 });
}
