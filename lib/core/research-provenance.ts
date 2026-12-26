import {researchUrlKey,sanitizeWebSources,type WebSource} from "./web-source.ts";
import {sourceQuality} from "./research-quality.ts";

async function fingerprint(text:string){
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
}

/** Build a portable manifest after final ranking. The caller supplies acquisition
 * time only if it was recorded. Never substitute export time for retrieval time. */
export async function evidenceManifest(rows:readonly WebSource[],query:string,retrievedAt?:string){
 const valid=sanitizeWebSources(rows);
 if(valid.length!==rows.length)throw Error("Invalid or duplicate evidence would change citation order");
 const timestamp=retrievedAt&&/^\d{4}-\d\d-\d\dT.+Z$/.test(retrievedAt)&&Number.isFinite(Date.parse(retrievedAt))
   ?new Date(retrievedAt).toISOString():null;
 const now=timestamp?Date.parse(timestamp):Date.now();
 return Promise.all(valid.map(async(row,index)=>{
  const canonicalUrl=researchUrlKey(row.url)!;
  const passage=row.excerpt?.trim()||null;
  const quality=sourceQuality(row,query,valid,now);
  const coverage=row.coverage??"";
  const provider=/^Tavily /.test(coverage)?"tavily":/^Brave /.test(coverage)?"brave":
    /^OpenRouter /.test(coverage)?"openrouter":/RSS/.test(coverage)?"rss":null;
  return {citation:index+1,sourceId:await fingerprint(canonicalUrl),canonicalUrl,displayUrl:row.url,
   title:row.title,publisher:row.publisherHost,publishedAt:row.publishedAt??null,retrievedAt:timestamp,
   relevantPassage:passage,contentHash:passage?await fingerprint(passage.normalize("NFC")):null,
   evidenceType:!passage?"metadata":coverage.includes("sayfa içeriğinden")?"document_excerpt":"snippet",
   provider,kind:quality.kind,qualityScore:quality.score,
   qualityFactors:{authority:quality.authority,relevance:quality.relevance,freshness:quality.freshness,corroborated:quality.corroborated}};
 }));
}
