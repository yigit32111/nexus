/** Local, lexical retrieval over already-authorized document chunks. No embedding service. */
type Chunk={fileName:string;content:string};
const terms=(s:string)=>s.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"").match(/[\p{L}\p{N}]{3,}/gu)??[];
const stop=new Set(["bir","ile","icin","olan","olarak","nedir","nasil","hangi","bana","hakkinda","the","and","for","what","this"]);
function stem(t:string){return t.replace(/(?:larinin|lerinin|lardan|lerden|larda|lerde|lari|leri|lar|ler|nin|nun|inin|unun)$/u,"");}
export function rankKnowledge(query:string,chunks:readonly Chunk[],limit=4){
 const q=[...new Set(terms(query).filter(t=>!stop.has(t)).map(stem))].slice(0,30);
 const docs=chunks.slice(0,120).map(c=>({fileName:c.fileName.slice(0,200),content:c.content.slice(0,12000),tokens:terms(c.content.slice(0,12000)).map(stem)}));
 const df=new Map(q.map(t=>[t,docs.filter(d=>d.tokens.includes(t)).length]));
 const avg=docs.reduce((s,d)=>s+d.tokens.length,0)/Math.max(1,docs.length);
 const ranked=docs.map((d,i)=>{
  const freq=new Map<string,number>();
  for(const t of d.tokens)freq.set(t,(freq.get(t)||0)+1);
  const score=q.reduce((sum,t)=>{
   const f=freq.get(t)||0;
   const idf=Math.log(1+(docs.length-(df.get(t)||0)+0.5)/((df.get(t)||0)+0.5));
   return sum+idf*(f*2.2)/(f+1.2*(0.25+0.75*d.tokens.length/Math.max(1,avg)));
  },0)+q.filter(t=>terms(d.fileName).map(stem).includes(t)).length*0.35;
  return {...d,i,score};
 }).filter(d=>d.score>0).sort((a,b)=>b.score-a.score||a.i-b.i);
 const out:Array<{fileName:string;content:string;score:number}>=[];
 const seen=new Set<string>();
 for(const d of ranked){
  if(seen.has(d.content))continue;
  seen.add(d.content);
  if(out.filter(x=>x.fileName===d.fileName).length>=2)continue;
  const windows=Array.from({length:Math.max(1,Math.ceil(d.content.length/1100))},(_,i)=>{
   const text=d.content.slice(i*1100,i*1100+1500);
   const tokens=new Set(terms(text).map(stem));
   return {text,i,score:q.filter(t=>tokens.has(t)).length};
  }).sort((a,b)=>b.score-a.score||a.i-b.i);
  out.push({fileName:d.fileName,content:windows[0].text,score:d.score});
  if(out.length>=Math.min(6,Math.max(1,limit)))break;
 }
 return out;
}
