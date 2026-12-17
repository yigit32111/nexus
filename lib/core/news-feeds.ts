import {boundedText,readNewsFeed,type SearchResult} from "./chat-web-research.ts";
import {safeResearchUrl} from "./web-source.ts";
import {broadTechNews,dayKey,filterDatedNews} from "./news-freshness.ts";

const feeds=[
 {url:"https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=en-US&gl=US&ceid=US:en",hosts:[],google:true},
 {url:"https://feeds.bbci.co.uk/news/technology/rss.xml",hosts:["bbc.com","bbc.co.uk"]},
 {url:"https://techcrunch.com/feed/",hosts:["techcrunch.com"]},
 {url:"https://www.theguardian.com/uk/technology/rss",hosts:["theguardian.com"]},
];
const trusted=["bbc.com","bbc.co.uk","reuters.com","apnews.com","techcrunch.com","theguardian.com","theverge.com","arstechnica.com","technologyreview.com","wired.com","cnbc.com","ft.com","bloomberg.com","nytimes.com","washingtonpost.com","euronews.com","engadget.com","tomshardware.com","zdnet.com"];
const allowed=(host:string,domains:readonly string[])=>domains.some(d=>host===d||host.endsWith("."+d));
const feedTags={
 link:/<link(?:\s[^>]*)?>([\s\S]*?)<\/link>/i,
 title:/<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/i,
 pubDate:/<pubDate(?:\s[^>]*)?>([\s\S]*?)<\/pubDate>/i,
 description:/<description(?:\s[^>]*)?>([\s\S]*?)<\/description>/i,
} as const;
function xmlText(item:string,tag:keyof typeof feedTags){
 const raw=item.match(feedTags[tag])?.[1]??"";
 return raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/<[^>]*>/g," ").replace(/&(?:amp|lt|gt|quot|apos|#39|nbsp);/g,e=>({"&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&apos;":"'","&#39;":"'","&nbsp;":" "}[e]??" ")).replace(/\s+/g," ").trim();
}
export function parsePublisherFeed(xml:string,domains:readonly string[],now=new Date()):SearchResult[]{
 const rows:SearchResult[]=[];
 for(const m of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)){
  const item=m[1];
  const url=safeResearchUrl(xmlText(item,"link"));
  const title=xmlText(item,"title");
  const timestamp=Date.parse(xmlText(item,"pubDate"));
  if(!url||!title||!Number.isFinite(timestamp)||timestamp>now.getTime())continue;
  const host=new URL(url).hostname;
  if(!allowed(host,domains))continue;
  const excerpt=xmlText(item,"description").slice(0,1000);
  rows.push({url,title:title.slice(0,180),excerpt,publisherHost:host,publishedAt:dayKey(new Date(timestamp)),coverage:excerpt?"Yayıncının RSS haber özeti":"Yayıncının RSS haber başlığı"});
  if(rows.length>=30)break;
 }
 return rows;
}
export async function broadNewsFeeds(query:string,window:"day"|"week"|undefined,signal:AbortSignal,fetcher=fetch,now=new Date()):Promise<SearchResult[]>{
 if(!window||!broadTechNews(query))return [];
 const tasks=feeds.map(async feed=>{
  const readSignal=AbortSignal.any([signal,AbortSignal.timeout(6000)]);
  const response=await fetcher(feed.url,{headers:{"User-Agent":"NEXUS research (https://nexus-ifn5.onrender.com)","Accept":"application/rss+xml, application/xml, text/xml"},cache:"no-store",redirect:"error",signal:readSignal});
  const raw=await boundedText(response,750000,false,readSignal);
  return feed.google?readNewsFeed(raw).filter(s=>allowed(s.publisherHost??"",trusted)):parsePublisherFeed(raw,feed.hosts,now);
 });
 const outcomes=await Promise.allSettled(tasks);
 return filterDatedNews(outcomes.flatMap(o=>o.status==="fulfilled"?o.value:[]),window,now);
}
