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
/** Calendar dates must round-trip exactly; Date.parse normalizes impossible dates. */
export function validPublicationDay(value:unknown):value is string{
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const timestamp=Date.parse(value+"T00:00:00Z");
 return Number.isFinite(timestamp)&&new Date(timestamp).toISOString().slice(0,10)===value;
}
export function providerPublicationDay(value:unknown,now=new Date()):string|undefined{
 if(typeof value!=="string"||!value||value.length>100)return undefined;
 if(/^\d{4}-\d{2}-\d{2}$/.test(value))return validPublicationDay(value)&&value<=dayKey(now)?value:undefined;
 // Accept timestamps with an explicit timezone, never a machine-local ambiguous date.
 const match=value.match(/^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/);
 if(!match||!validPublicationDay(match[1]))return undefined;
 const timestamp=Date.parse(value);
 return Number.isFinite(timestamp)&&timestamp<=now.getTime()?dayKey(new Date(timestamp)):undefined;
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
 return rows.filter(row=>validPublicationDay(row.publishedAt)&&row.publishedAt>=start&&row.publishedAt<=today&&isArticle(row)&&!/\bdizin(?:i)?\s+tarihi\b/u.test(norm(row.coverage??"")));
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

/** Tavily max_age_hours controls cached-copy age, not publication date.
 * Supported range is 1–720; never restrict latest product queries to today's publications. Keep explicit historical queries unrestricted; dated news
 * is handled separately by the stricter Istanbul publication window. */
export function researchFreshnessHours(request:Request,now=new Date()):number|undefined{
 if(!request.fresh||researchWindow(request))return undefined;
 const q=norm(request.query);
 const years=q.match(/\b(?:19|20)\d{2}\b/gu)||[];
 if(years.some(y=>y!==String(now.getUTCFullYear())))return undefined;
 if(/\b(?:bugun\w*|today|son 24 saat|su anda|right now|canli skor|live score)\b/u.test(q))return 24;
 if(/\b(?:en yeni|en son|son surum|latest|newest|release|model\w*|surum\w*|ekran kart\w*|duyuru\w*|cikis tarihi)\b/u.test(q))return 720;
 return 168;
}
