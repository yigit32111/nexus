import {boundedText,type SearchResult} from "./chat-web-research.ts";

const sources=[
 {match:/\b(?:openai|chatgpt|gpt)[\s'’\d-]/i,topic:/\b(?:model\w*|gpt|surum\w*|release|chatgpt)\b/i,url:"https://help.openai.com/en/articles/6825453-chatgpt-release-notes",title:"OpenAI — ChatGPT release notes"},
 {match:/\b(?:openai|chatgpt|gpt)[\s'’\d-]/i,topic:/\b(?:model\w*|gpt|surum\w*|release)\b/i,url:"https://help.openai.com/en/articles/9624314-model-release-notes",title:"OpenAI — Model release notes"},
];
function normalized(s:string){return s.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"")}
function plain(html:string){
 return html.replace(/<(script|style|svg|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi," ").replace(/<[^>]+>/g," ").replace(/&(?:nbsp|amp|quot|#39|lt|gt);/g," ").replace(/\s+/g," ").trim();
}
export function releaseEvidence(html:string):string{
 // Only bounded release article text; preserve date headings and associated paragraphs.
 const article=html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1]||html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]||"";
 if(!article)return "";
 const text=plain(article);
 const start=text.search(/\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+20\d{2}\b/i);
 if(start<0)return "";
 return text.slice(start,start+1000);
}
export async function officialReleaseSearch(query:string,signal:AbortSignal,fetcher=fetch):Promise<SearchResult[]>{
 const q=normalized(query)+" ";
 const selected=sources.filter(s=>s.match.test(q)&&s.topic.test(q));
 if(!selected.length)return [];
 const tasks=selected.map(async s=>{
  const response=await fetcher(s.url,{headers:{"User-Agent":"NEXUS research (https://nexus-ifn5.onrender.com)","Accept":"text/html"},cache:"no-store",redirect:"error",signal:AbortSignal.any([signal,AbortSignal.timeout(8000)])});
  const evidence=releaseEvidence(await boundedText(response,1_500_000));
  return evidence?[{title:s.title,url:s.url,excerpt:evidence,publisherHost:new URL(s.url).hostname,coverage:"Resmî sürüm notlarından alıntı"}]:[];
 });
 // Provider catalog is a supplementary source, not evidence of the newest official release.
 tasks.push((async()=>{
  const r=await fetcher("https://openrouter.ai/api/v1/models",{cache:"no-store",redirect:"error",signal:AbortSignal.any([signal,AbortSignal.timeout(6000)])});
  const raw=await boundedText(r,2_000_000);if(!raw)return [];
  const data=JSON.parse(raw);
  const rows=Array.isArray(data?.data)?data.data.filter((m:any)=>typeof m?.id==="string"&&m.id.startsWith("openai/")&&typeof m.created==="number"&&Number.isFinite(m.created)&&m.created>0&&m.created<=Date.now()/1000&&m.active!==false&&(!m.expiration_date||Date.parse(m.expiration_date)>Date.now())).sort((a:any,b:any)=>b.created-a.created).slice(0,5):[];
  const excerpt=rows.map((m:any)=>m.id+" · katalog oluşturma tarihi "+new Date(m.created*1000).toISOString().slice(0,10)).join("; ");
  return excerpt?[{title:"OpenRouter — OpenAI model kataloğu",url:"https://openrouter.ai/models",excerpt:excerpt+" . Bunlar katalog kayıtlarıdır; OpenAI'ın resmî çıkış tarihini veya en yeni ChatGPT modelini kanıtlamaz.",publisherHost:"openrouter.ai",coverage:"Canlı sağlayıcı kataloğu"}]:[];
 })());
 const outcomes=await Promise.allSettled(tasks);
 return outcomes.flatMap(o=>o.status==="fulfilled"?o.value:[]);
}
