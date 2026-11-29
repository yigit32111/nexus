import type {SearchResult} from "./chat-web-research.ts";
type Request={query:string;topic:string;fresh:boolean;newsWindow?:"day"|"week"};
const norm=(s:string)=>s.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");
export function newsWindow(query:string):"day"|"week"|undefined{
 const q=norm(query);
 if(!/\b(?:haber\w*|gundem\w*|gelisme\w*|news|headlines)\b/u.test(q))return undefined;
 if(/\b(?:bugun\w*|today|son dakika|son 24 saat)\b/u.test(q))return "day";
 if(/\b(?:bu hafta|son 7 gun|this week|last 7 days)\b/u.test(q))return "week";
 return undefined;
}
export function researchWindow(request:Request){return request.newsWindow??newsWindow(request.query);}
export function dayKey(now:Date){
 return new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
}
export function isArticle(row:SearchResult){
 try{
 const u=new URL(row.url), path=u.pathname.replace(/\/+$/,"");
 if(u.hostname==="news.google.com"&&path.startsWith("/rss/articles/"))return true;
 if(/(?:^|\.)youtube\.com$|(?:^|\.)youtu\.be$/i.test(u.hostname))return false;
 if(!path||/\/(?:news|haberler?|teknoloji|technology|bilim-teknoloji|science|next|gundem|category|kategori|tag|etiket|latest|index(?:\.html)?)$/i.test(path))return false;
 const title=norm(row.title);
 if(/^(?:teknoloji haberleri|bilim ve teknoloji haberleri|son dakika haberleri|technology news|latest news)(?:\s*(?:20\d{2}|[|–-]).*|\s*)$/u.test(title))return false;
 return true;
 }catch{return false}
}
export function filterDatedNews(rows:readonly SearchResult[],window:"day"|"week",now=new Date()){
 const today=dayKey(now);
 const start=window==="day"?today:dayKey(new Date(now.getTime()-6*86400000));
 return rows.filter(row=>row.publishedAt&&/^\d{4}-\d{2}-\d{2}$/.test(row.publishedAt)&&row.publishedAt>=start&&row.publishedAt<=today&&isArticle(row)&&!/\bdizin(?:i)?\s+tarihi\b/u.test(norm(row.coverage??"")));
}
