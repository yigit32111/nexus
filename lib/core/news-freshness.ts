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
 if(/\/(?:opinion|columns?|columnists?|kose-yazilari|yazarlar|editorial)(?:\/|$)/i.test(path)||/^(?:opinion|editorial|yorum|kose yazisi)\s*[:|–-]/u.test(title))return false;
 if(/^(?:teknoloji haberleri|bilim ve teknoloji haberleri|son dakika haberleri|technology news|latest news)(?:\s*(?:20\d{2}|[|–-]).*|\s*)$/u.test(title))return false;
 return true;
 }catch{return false}
}
export function filterDatedNews(rows:readonly SearchResult[],window:"day"|"week",now=new Date()){
 const today=dayKey(now);
 const start=window==="day"?today:dayKey(new Date(now.getTime()-6*86400000));
 return rows.filter(row=>row.publishedAt&&/^\d{4}-\d{2}-\d{2}$/.test(row.publishedAt)&&row.publishedAt>=start&&row.publishedAt<=today&&isArticle(row)&&!/\bdizin(?:i)?\s+tarihi\b/u.test(norm(row.coverage??"")));
}

/** Only rewrite broad technology news requests; preserve named entities and narrower constraints. */
export function broadTechNews(query:string){
 const q=norm(query).replace(/[^\p{L}\p{N}\s]/gu," ").trim();
 const terms=q.split(/\s+/);
 if(!terms.some(t=>/^(?:teknoloji|technology|tech)$/.test(t)))return false;
 if(!terms.some(t=>/^(?:haber\w*|gundem\w*|gelisme\w*|news|headlines)$/.test(t)))return false;
 return terms.every(t=>/^(?:\d+|bugun\w*|dunya\w*|global|worldwide|world|today|this|week|last|en|onemli|onemli\w*|top|major|latest|teknoloji|technology|tech|haber\w*|gundem\w*|gelisme\w*|news|headlines|nedir|neler\w*|nelerdir|listele|soyle|ver|bana|bu|hafta|son|gun|saat|ve|the|in|of|what|are|is)$/.test(t));
}
export function newsSearchQuery(query:string,window:"day"|"week",now=new Date()){
 if(!broadTechNews(query))return query.trim();
 return "Major global technology news, AI, semiconductors, consumer technology and technology companies — individual news articles published "+(window==="day"?dayKey(now):"in the last seven days");
}
