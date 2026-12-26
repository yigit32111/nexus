import {foldIntent} from "./local-intent.ts";
import type {SearchResult} from "./chat-web-research.ts";

// Registry of known publisher identities and supported archive formats. A
// question never supplies the hostname, path template or competition slug.
const publishers=[
 {name:"Fenerbahçe",domain:"fenerbahce.org"},
 {name:"Liverpool",domain:"liverpoolfc.com",archive:"https://www.liverpoolfc.com"},
] as const;
export const clubDomains=publishers.map(p=>p.domain);
type Archive=Extract<typeof publishers[number],{archive:string}>;
export const archives=publishers.filter((p):p is Archive=>"archive" in p);
const names=new Map(publishers.map(p=>[foldIntent(p.name),p.name]));
const year=/\b(?:19|20)\d{2}\b/u;
const cue=/\b(?:mac(?:i|ini|in|inda|inin|lar|lari)?|karsilasma\w*|skor\w*|fikstur\w*|kac kac|football match|soccer match|match (?:score|results?|report)|fixture[s]?|final score|who scored)\b/u;
const exclude=/\b(?:hesab\w*|benim|bizim|arkadas\w*|ozel|my|our|private|password|secret|api[ _-]?key|film\w*|dizi\w*|code|regex|pattern|color|duzenle|ozetle|translate|cevir|hikaye|story)\b/u;
const filler=/^(?:bana|webde|webden|internette|internetten|online|hakkinda|bilgi|ver|bul|mac(?:i|ini|in|inda|inin|lar|lari)?|skor\w*|sonuc\w*|fikstur\w*|karsilasma\w*|bitti|kac|ne|oldu|ve|ile|karsi|daki|deki|yil\w*|search|the|web|for|match|matches|fixture|fixtures|score|result|results|final|between|vs|versus|and|what|was|of|who|won|please|in|on|find|show|me|game|football|soccer|yesterday|today|last|night|did|win|play|arastir|soyle|lutfen)$/u;
const display=(part:string)=>names.get(foldIntent(part))??part.slice(0,1).toUpperCase()+part.slice(1);

/** Match vocabulary is enough for previously unseen teams. Without any
 * sporting cue, two arbitrary capitalized words may be private names. */
export function fixtureQuery(raw:string,overrideYear?:string){
 if(raw.length>250||/@|https?:|[\r\n]|\d{10}/iu.test(raw))return null;
 const text=foldIntent(raw);
 if(exclude.test(text))return null;
 const parts=(raw.replace(/['’](?:nin|nun|nın|nün|ın|in|un|ün|s)\b/giu,"").match(/[\p{L}][\p{L}\p{M}\d]*/gu)??[])
  .filter(p=>!filler.test(foldIntent(p)));
 if(parts.length<2||parts.length>8)return null;
 const known=parts.every(p=>names.has(foldIntent(p)));
 const sport=cue.test(text)||(/\b(?:vs|versus)\b/u.test(text)&&/\b(?:match|score|result|football|soccer)\b/u.test(text));
 if(!sport&&!known)return null;
 const dates=[...new Set(text.match(/\b(?:19|20)\d{2}\b/gu))];
 if(!overrideYear&&dates.length>1)return null;
 const date=overrideYear??text.match(year)?.[0];
 return [...parts.map(display),...(date?[date]:[])].join(" ");
}

export function fixtureArchive(query:string){
 const parts:string[]=foldIntent(query).match(/[\p{L}]+/gu)??[];
 if(parts.length<2)return;
 return archives.find(p=>parts.includes(foldIntent(p.name)));
}

// Both scores must belong to the same valid card. Never derive a score or
// date from a previous assistant response, or fetch a URL found in the page.
export function readFixtureCards(html:string,query:string,source:Archive):SearchResult[]{
 const matches:SearchResult[]=[];
 const requestedYear=query.match(year)?.[0];
 const spellings=new Map((query.match(/[\p{L}]+/gu)??[]).map(word=>[foldIntent(word),display(word)]));
 const team=(slug:string)=>slug.split("-").map(word=>spellings.get(word)??display(word)).join(" ");
 const cards=html.matchAll(/<article\b[^>]{0,512}\bdata-testid="fixture-card-slotted"[^>]{0,512}>([\s\S]{1,24000}?)<\/article>/g);
 for(const [,card] of cards){
  const link=card.match(/href="(\/matches\/mens-team\/([a-z0-9-]{1,70})-v-([a-z0-9-]{1,70})-(uefa-champions-league|premier-league|fa-cup|carabao-cup)-(\d{4})(\d{2})(\d{2}))"/);
  if(!link)continue;
  const [,path,home,away,competition,y,month,day]=link;
  if(![home,away].includes(foldIntent(source.name))||home===away||(requestedYear&&y!==requestedYear))continue;
  const teams=new Set([...home.split("-"),...away.split("-")]);
  if([...spellings.keys()].some(word=>!filler.test(word)&&!teams.has(word)))continue;
  const publishedAt=y+"-"+month+"-"+day;
  const time=Date.parse(publishedAt);
  if(!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==publishedAt)continue;
  const scores=[...card.matchAll(/<span\b[^>]{0,500}class="[^"]{0,300}__score__[^"]{0,300}"[^>]{0,300}>\s*(\d{1,2})\s*<\/span>/g)];
  const score=scores.length===2?" "+scores[0][1]+"-"+scores[1][1]+" ":" – ";
  const label=competition==="uefa-champions-league"?"UEFA Şampiyonlar Ligi":competition.replaceAll("-"," ");
  matches.push({title:team(home)+score+team(away),url:source.archive+path,publishedAt,coverage:"Resmî maç arşivi",
   excerpt:day+"."+month+"."+y+" · "+label+" · "+source.name+" FC resmî maç arşivi"});
 }
 return matches;
}
