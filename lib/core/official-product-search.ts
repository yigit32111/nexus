import {boundedText,type SearchResult} from "./chat-web-research.ts";

const normalize=(value:string)=>value.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");
type ProductSource={entity:RegExp;topic:RegExp;url:string;title:string;marker:RegExp};
const sources:ProductSource[]=[
 {entity:/\b(?:nvidia|geforce|rtx)\b/,topic:/\b(?:ekran|kart\w*|gpu|graphics|geforce|rtx)\b/,url:"https://www.nvidia.com/en-us/geforce/graphics-cards/",title:"NVIDIA — GeForce graphics cards",marker:/\b(?:GeForce\s+)?RTX[™®]?\s+\d{2}\s+Series\b/gi},
 {entity:/\b(?:nvidia|geforce|rtx)\b/,topic:/\b(?:ekran|kart\w*|gpu|graphics|geforce|rtx)\b/,url:"https://www.nvidia.com/en-us/geforce/graphics-cards/compare/",title:"NVIDIA — Current and previous GeForce graphics cards",marker:/\b(?:GeForce\s+)?RTX[™®]?\s+\d{4}(?:\s+(?:Ti|SUPER)){0,2}\b/gi},
];
function plain(html:string){
 return html.replace(/<(script|style|svg|noscript|nav|footer)\b[^>]*>[\s\S]*?<\/\1>/gi," ").replace(/<[^>]+>/g," ").replace(/&(?:nbsp|amp|quot|#39|lt|gt);/g," ").replace(/\s+/g," ").trim();
}
export function productPageEvidence(html:string,marker:RegExp):string{
 const region=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]||html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1]||html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1]||"";
 const body=plain(region);
 // Callers use fixed developer-authored global expressions. No query or page
 // content is compiled as a pattern. Reset the cursor without mutating callers.
 if(!marker.global)return "";
 const previousIndex=marker.lastIndex;
 let matches:RegExpMatchArray[];
 try{marker.lastIndex=0;matches=[...body.matchAll(marker)];}
 finally{marker.lastIndex=previousIndex;}
 if(!matches.length)return "";
 const unique=new Set<string>(),excerpts:string[]=[];
 for(const m of matches){
  const key=m[0].toLowerCase().replace(/^geforce\s+/,"");
  if(unique.has(key))continue;
  unique.add(key);
  const i=m.index??0;
  excerpts.push(body.slice(Math.max(0,i-55),i+m[0].length+65).trim());
  if(excerpts.join(" … ").length>=850||excerpts.length>=9)break;
 }
 return excerpts.join(" … ").slice(0,1000);
}
export async function officialProductSearch(query:string,signal:AbortSignal,fetcher=fetch):Promise<SearchResult[]>{
 const q=normalize(query);
 // Historical questions should not be answered from a current catalog alone.
 if(/\b(?:19|20)\d{2}\b/.test(q)&&!q.includes(String(new Date().getUTCFullYear())))return [];
 const selected=sources.filter(s=>s.entity.test(q)&&s.topic.test(q));
 const outcomes=await Promise.allSettled(selected.map(async s=>{
  const readSignal=AbortSignal.any([signal,AbortSignal.timeout(8000)]);
  const response=await fetcher(s.url,{headers:{"User-Agent":"NEXUS research (https://nexus-ifn5.onrender.com)","Accept":"text/html"},cache:"no-store",redirect:"error",signal:readSignal});
  const excerpt=productPageEvidence(await boundedText(response,4_000_000,false,readSignal),s.marker);
  return excerpt?[{title:s.title,url:s.url,excerpt,publisherHost:new URL(s.url).hostname,coverage:"Resmî güncel ürün kataloğundan alıntı"}]:[];
 }));
 return outcomes.flatMap(o=>o.status==="fulfilled"?o.value:[]);
}
