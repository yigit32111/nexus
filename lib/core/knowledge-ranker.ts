import {knowledgeIdentifiers,requestedKnowledgeIdentifiers,matchesKnowledgeIdentifier} from "./knowledge-identifiers.ts";
/** Bounded local passage retrieval over already-authorized documents. No embedding/API calls. */
type Chunk={id?:string;fileName:string;content:string};
const terms=(s:string)=>s.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"").match(/[\p{L}\p{N}]{3,}/gu)??[];
const stop=new Set(["bir","ile","icin","olan","olarak","nedir","nasil","hangi","bana","hakkinda","the","and","for","what","this"]);
function stem(t:string){return t.replace(/(?:larinin|lerinin|lardan|lerden|larda|lerde|lari|leri|lar|ler|nin|nun|inin|unun)$/u,"");}
const tokens=(s:string)=>terms(s).filter(t=>!stop.has(t)).map(stem).filter(t=>t.length>=3);
function grams(s:string){return new Set(Array.from({length:Math.max(0,s.length-2)},(_,i)=>s.slice(i,i+3)));}
function similarity(a:Set<string>,b:Set<string>){let n=0;for(const g of a)if(b.has(g))n++;return 2*n/Math.max(1,a.size+b.size);}
function windows(content:string){
 const out:string[]=[];
 for(let start=0;start<content.length;start+=1100){
  const end=Math.min(start+1500,content.length);
  out.push(content.slice(start,end));
  if(end===content.length)break;
 }
 return out;
}
export function rankKnowledge(query:string,chunks:readonly Chunk[],limit=4){
 const identifiers=requestedKnowledgeIdentifiers(query);
 const q=[...new Set([...identifiers,...tokens(query.slice(0,1024))])].slice(0,30);
 if(!q.length)return [];
 const seen=new Set<string>();
 // Cache only within this request, bounded by the current authorized corpus.
 const normalizedWindows=new Map<string,string[]>();
 const stems=new Map<string,string>();
 const tokenize=(value:string)=>{
  const cached=normalizedWindows.get(value);if(cached)return cached;
  const out:string[]=[];
  for(const term of terms(value)){
   if(stop.has(term))continue;
   let base=stems.get(term);
   if(base===undefined){base=stem(term);if(stems.size<2048)stems.set(term,base);}
   if(base.length>=3)out.push(base);
  }
  // Only uncommon compatibility characters can introduce a hyphen or underscore.
  if(/[-_]|[^\x00-\x7fçÇğĞıİöÖşŞüÜ]/u.test(value))out.push(...knowledgeIdentifiers(value));
  if(value.length<=1500&&normalizedWindows.size<64)normalizedWindows.set(value,out);
  return out;
 };
 const docs=chunks.slice(0,120).flatMap(c=>{
  const content=c.content.slice(0,12000);
  const identity=JSON.stringify([c.id??c.fileName,content]);
  if(!content.trim()||seen.has(identity))return [];
  seen.add(identity);
  return [{docId:c.id,fileName:c.fileName.slice(0,200),content,tokens:tokenize(content)}];
 });
 const documentTerms=docs.map(d=>{
  const unique=new Set(d.tokens);
  if(d.content.length>1500)d.tokens=[];
  return unique;
 });
 // These weights are invariant across every window of the same query.
 const weights=new Map(q.map(t=>{
  let df=0;
  for(const terms of documentTerms)if(terms.has(t))df++;
  return [t,Math.log(1+(docs.length-df+0.5)/(df+0.5))] as const;
 }));
 // Numeric values and alphanumeric identifiers must match exactly, not by spelling similarity.
 const fuzzyWord=(t:string)=>t.length>=5&&t.length<=40&&/^\p{L}+$/u.test(t);
 const qgrams=new Map(q.filter(fuzzyWord).map(t=>[t,grams(t)]));
 // Bound memoization to this invocation; no document terms persist across accounts.
 const gramCache=new Map<string,Set<string>>();
 const cachedGrams=(word:string)=>{
  const cached=gramCache.get(word);if(cached)return cached;
  const value=grams(word);if(gramCache.size<4096)gramCache.set(word,value);return value;
 };
 const phrase=q.join(" ");
 const ranked=docs.map((d,i)=>{
  const name=new Set(tokens(d.fileName));
  const nameBonus=q.filter(t=>name.has(t)).length*0.2;
  const best=windows(d.content).map((content,j)=>{
   if(!matchesKnowledgeIdentifier(identifiers,content))return {content,j,score:0};
   // A single-window document already has its complete token list.
   const words=content===d.content?d.tokens:tokenize(content);
   const freq=new Map<string,number>();
   for(const t of words)freq.set(t,(freq.get(t)||0)+1);
   let score=0,coverage=0;
   const lengthNorm=1.2*(0.25+0.75*words.length/220);
   for(const t of q){
    const f=freq.get(t)||0;
    if(f){
     score+=weights.get(t)!*(f*2.2)/(f+lengthNorm);
     coverage++;
    }else{
     const g=qgrams.get(t);
     if(g){
      let max=0;
      for(const w of freq.keys()){
       if(!fuzzyWord(w)||Math.abs(w.length-t.length)>2||w.slice(0,2)!==t.slice(0,2))continue;
       max=Math.max(max,similarity(g,cachedGrams(w)));
      }
      if(max>=0.75){score+=weights.get(t)!*max*0.22;coverage+=0.25;}
     }
    }
   }
   if(coverage===0)return {content,j,score:0};
   const exactPhrase=q.length>1&&(" "+words.join(" ")+" ").includes(" "+phrase+" ");
   score*=0.6+0.4*coverage/q.length;
   if(exactPhrase)score+=1.4;
   score+=nameBonus;
   return {content,j,score};
  }).sort((a,b)=>b.score-a.score||a.j-b.j)[0];
  return {docId:d.docId,fileName:d.fileName,content:best?.content??"",score:best?.score??0,i};
 }).filter(d=>d.score>0).sort((a,b)=>b.score-a.score||a.i-b.i);
 const out:Array<{docId?:string;fileName:string;content:string;score:number}>=[];
 const cap=Math.min(6,Math.max(1,Number.isFinite(limit)?Math.trunc(limit):4));
 for(const d of ranked){
  if(out.filter(x=>(x.docId??x.fileName)===(d.docId??d.fileName)).length>=2)continue;
  if(out.some(x=>(x.docId??x.fileName)===(d.docId??d.fileName)&&x.content===d.content))continue;
  out.push({...(d.docId?{docId:d.docId}:{}),fileName:d.fileName,content:d.content,score:d.score});
  if(out.length>=cap)break;
 }
 return out;
}
