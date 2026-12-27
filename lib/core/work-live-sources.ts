import {boundedText,generalSearchTerms,readNewsFeed,type SearchResult} from "./chat-web-research.ts";
import {foldIntent} from "./local-intent.ts";
import {dayKey,providerPublicationDay,isArticle} from "./news-freshness.ts";

const dayMs=86400000;
const official="Resmî güncel sürüm dizini";
const currencyCodes={USD:/\b(?:dolar\w*|usd|dollar)\b/,EUR:/\b(?:euro\w*|avro\w*|eur)\b/,GBP:/\b(?:sterlin\w*|gbp)\b/};
export function parseRates(xml:string,query:string,now=new Date()):SearchResult[]{
 const date=xml.match(/<Tarih_Date\b[^>]*\bTarih="(\d\d)\.(\d\d)\.(\d{4})"/);
 if(!date)return [];
 const publishedAt=providerPublicationDay(date[3]+"-"+date[2]+"-"+date[1],now);
 if(!publishedAt||publishedAt<dayKey(new Date(+now-7*dayMs)))return [];
 const currencies=Object.entries(currencyCodes).filter(([,pattern])=>pattern.test(foldIntent(query))).map(([code])=>code);
 const rates:string[]=[];
 for(const row of xml.matchAll(/<Currency\b[^>]*CurrencyCode="([A-Z]{3})"[^>]*>([\s\S]*?)<\/Currency>/g)){
  if(!(currencies.length?currencies:Object.keys(currencyCodes)).includes(row[1]))continue;
  const buy=row[2].match(/<ForexBuying>(\d{1,6}\.\d{1,6})<\/ForexBuying>/)?.[1];
  const sell=row[2].match(/<ForexSelling>(\d{1,6}\.\d{1,6})<\/ForexSelling>/)?.[1];
  if(buy&&sell&&Number(buy)>0&&Number(sell)>0&&/<Unit>1<\/Unit>/.test(row[2]))rates.push("1 "+row[1]+" alış "+buy+" TL, satış "+sell+" TL");
 }
 return rates.length?[{title:"TCMB · Gösterge niteliğindeki döviz kurları",url:"https://www.tcmb.gov.tr/kurlar/today.xml",publishedAt,
  coverage:"Resmî kur bülteni",excerpt:publishedAt+" · "+rates.join(" · ")+". Anlık piyasa fiyatı değildir."}]:[];
}

// Extra Work adapters run only after the public-query and quota checks.
// Fixed destinations, bounded reads and independent failures for every task.
export async function workLiveSources(query:string,window:"day"|"week"|undefined,signal:AbortSignal,fetcher=fetch):Promise<SearchResult[]>{
 const q=foldIntent(query);
 const deadline=AbortSignal.any([signal,AbortSignal.timeout(5200)]);
 async function get(url:string){
  const response=await fetcher(url,{signal:deadline,redirect:"error",cache:"no-store",credentials:"omit",headers:{"User-Agent":"NEXUS research (https://nexus-ifn5.onrender.com)"}});
  return boundedText(response,750000,false,deadline);
 }
 const tasks:Promise<SearchResult[]>[]=[];
 if(!window&&/\b(?:surum\w*|version\w*|latest|release\w*|en yeni|en son)\b/.test(q)){
  if(/\bpython\b/.test(q)){
   const url="https://www.python.org/downloads/";
   tasks.push(get(url).then(html=>{
    const version=html.match(/href="\/downloads\/release\/python-\d+\/">\s*Download Python (\d+\.\d+\.\d+)\s*<\/a>/i)?.[1];
    return version?[{title:"Python.org · Downloads",url,coverage:official,excerpt:"Download Python "+version}]:[];
   }));
  }
  if(/\bnode(?:\.?js)?\b/.test(q)){
   const url="https://nodejs.org/dist/index.json";
   tasks.push(get(url).then(raw=>{
    const rows=JSON.parse(raw);
    if(!Array.isArray(rows))return [];
    const releases=rows.filter(row=>typeof row?.version==="string"&&/^v\d+\.\d+\.\d+$/.test(row.version)&&providerPublicationDay(row.date));
    const selected=releases.find(row=>!/\blts\b/.test(q)||!!row.lts);
    return selected?[{title:"Node.js · Releases",url,coverage:official,publishedAt:selected.date,excerpt:"Node.js "+selected.version+" · "+selected.date+(selected.lts?" · LTS":" · Current")}]:[];
   }));
  }
 }
 if(!window&&/\b(?:doviz|tcmb|dolar\w*|euro\w*|avro\w*|sterlin\w*|usd|eur|gbp)\b/.test(q)&&/\b(?:kur\w*|kac|tl|try|ne kadar|rate)\b/.test(q)){
  tasks.push(get("https://www.tcmb.gov.tr/kurlar/today.xml").then(xml=>parseRates(xml,query)));
 }
 if(window||/\b(?:haber\w*|gundem\w*|gelisme\w*|news|headlines|son dakika|bu sezon|sonuc\w*|mac\w*|puan durum\w*)\b/.test(q)){
  const terms=generalSearchTerms(query).filter(w=>!/^(?:haber\w*|bugun\w*|gelisme\w*|gundem\w*|neler\w*|listele|ozetle|news|headlines|today|this|week|bu|hafta|dun|son|dakika|gun)$/u.test(foldIntent(w))).slice(0,5);
  const params=new URLSearchParams({hl:"tr",gl:"TR",ceid:"TR:tr"});
  if(terms.length)params.set("q",terms.join(" ")+" when:"+(window==="day"?"1d":"7d"));
  tasks.push(get("https://news.google.com/rss"+(terms.length?"/search":"")+"?"+params).then(readNewsFeed));
 }
 const results=await Promise.allSettled(tasks);
 return results.flatMap(result=>result.status==="fulfilled"?result.value:[]);
}

// A live catalogue can be authoritative without a publication date.
// Undated encyclopedias and timestamps assigned by an index cannot establish recency.
export function currentWorkRows(rows:SearchResult[],query:string,now=new Date()){
 const q=foldIntent(query);
 const historical=[...q.matchAll(/\b(?:19|20)\d{2}\b/g)].some(m=>Number(m[0])<now.getFullYear());
 if(historical)return rows;
 const days=/\b(?:bugun\w*|today|son dakika)\b/.test(q)?1:/\b(?:haber\w*|news|gundem\w*|bu hafta|gelisme\w*|skor|mac\w*)\b/.test(q)?7:31;
 const oldest=dayKey(new Date(+now-(days-1)*dayMs));
 return rows.filter(row=>{
  const coverage=row.coverage??"";
  const day=providerPublicationDay(row.publishedAt,now);
  if(row.publishedAt&&!day)return false;
  if(coverage.startsWith("Resmî")||coverage==="Canlı sağlayıcı kataloğu")return true;
  if(/Vikipedi|dizin tarihi/i.test(coverage))return false;
  if(day)return day>=oldest&&(!/haber başlığı/i.test(coverage)||isArticle(row));
  return /^(?:Tavily |Brave )/.test(coverage)&&!!row.excerpt;
 });
}
