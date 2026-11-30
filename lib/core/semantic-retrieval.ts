import {rankKnowledge} from "./knowledge-ranker.ts";
import {OPENROUTER_BASE} from "./free-catalog.ts";
type Chunk={fileName:string;content:string};
const MODEL="nvidia/nemotron-3.5-embed-1b:free";
const zero=(v:unknown)=> (typeof v==="number"||typeof v==="string")&&String(v).trim()!==""&&Number(v)===0;
export function freeEmbeddingAvailable(payload:any,now=Date.now()){
 return Array.isArray(payload?.data)&&payload.data.some((m:any)=>m?.id===MODEL&&m.active!==false&&m.pricing&&zero(m.pricing.prompt)&&Object.values(m.pricing).every(zero)&&(!m.expiration_date||Date.parse(m.expiration_date)>now));
}
export function cosine(a:readonly number[],b:readonly number[]){
 if(!a.length||a.length!==b.length||a.length>4096)return 0;
 let dot=0,x=0,y=0;
 for(let i=0;i<a.length;i++){if(!Number.isFinite(a[i])||!Number.isFinite(b[i]))return 0;dot+=a[i]*b[i];x+=a[i]*a[i];y+=b[i]*b[i];}
 return x&&y?Math.max(-1,Math.min(1,dot/Math.sqrt(x*y))):0;
}
export function parseVectors(payload:any,count:number){
 if(payload?.model!==MODEL||!Array.isArray(payload?.data)||payload.data.length!==count)return null;
 if(payload?.usage?.cost!==undefined&&!zero(payload.usage.cost))return null;
 const result:number[][]=Array.from({length:count},()=>[]);
 for(const row of payload.data){
  const i=row?.index,v=row?.embedding;
  if(!Number.isInteger(i)||i<0||i>=count||result[i].length||!Array.isArray(v)||v.length<16||v.length>4096||!v.every((n:unknown)=>typeof n==="number"&&Number.isFinite(n)&&Math.abs(n)<=100)||!v.some((n:number)=>n!==0))return null;
  result[i]=v;
 }
 return result.every(v=>v.length===result[0].length&&v.length>0)?result:null;
}
export function hybridRank(query:string,docs:readonly Chunk[],queryVector:number[],vectors:number[][]){
 const lexical=rankKnowledge(query,docs,6);
 const semantic=docs.map((d,i)=>({...d,similarity:cosine(queryVector,vectors[i]||[])})).filter(d=>d.similarity>=0.35).sort((a,b)=>b.similarity-a.similarity);
 const seen=new Map<string,{fileName:string;content:string;score:number}>();
 const add=(d:Chunk,score:number)=>{const k=JSON.stringify([d.fileName,d.content]);const old=seen.get(k);seen.set(k,{...d,score:(old?.score||0)+score});};
 lexical.forEach((d,i)=>add(d,1/(10+i)));
 semantic.slice(0,6).forEach((d,i)=>add({fileName:d.fileName,content:d.content},1/(10+i)));
 return [...seen.values()].sort((a,b)=>b.score-a.score).slice(0,4);
}
export async function semanticKnowledge(query:string,chunks:readonly Chunk[],key:string,signal:AbortSignal,fetcher=fetch){
 const fallback=rankKnowledge(query,chunks);
 if(!query.trim()||!chunks.length||!key||signal.aborted)return fallback;
 try{
  const headers={Authorization:"Bearer "+key,"Content-Type":"application/json"};
  const fetchSignal=AbortSignal.any([signal,AbortSignal.timeout(10000)]);
  const catalog=await fetcher(OPENROUTER_BASE+"/embeddings/models",{headers,signal:fetchSignal,redirect:"error",cache:"no-store"});
  if(!catalog.ok||!freeEmbeddingAvailable(await catalog.json()))return fallback;
  const pool:Chunk[]=[];
  const unique=new Set<string>();
  for(const d of chunks.slice(0,120)){
   for(let p=0;p<Math.min(12000,d.content.length);p+=1100){
    const content=d.content.slice(p,p+1500),k=JSON.stringify([d.fileName,content]);
    if(content.trim()&&!unique.has(k)){unique.add(k);pool.push({fileName:d.fileName,content});}
    if(p+1500>=d.content.length)break;
   }
  }
  // Keep work bounded; lexical hits plus deterministic coverage of other passages.
  const candidates=[...fallback.map(d=>({fileName:d.fileName,content:d.content}))];
  const chosen=new Set(candidates.map(d=>JSON.stringify([d.fileName,d.content])));
  const slots= Math.min(24-candidates.length,pool.length);
  for(let i=0;i<slots;i++){
   const d=pool[Math.floor(i*pool.length/slots)],k=JSON.stringify([d.fileName,d.content]);
   if(!chosen.has(k)){chosen.add(k);candidates.push(d);}
  }
  if(!candidates.length)return fallback;
  const embed=async(input:string[],input_type:string)=>{
   const r=await fetcher(OPENROUTER_BASE+"/embeddings",{method:"POST",headers,signal:fetchSignal,redirect:"error",cache:"no-store",body:JSON.stringify({model:MODEL,input,input_type,encoding_format:"float",provider:{allow_fallbacks:false,max_price:{prompt:0,completion:0,request:0,image:0}}})});
   return r.ok?parseVectors(await r.json(),input.length):null;
  };
  const q=await embed([query.slice(0,1024)],"search_query");
  if(!q)return fallback;
  const vectors=await embed(candidates.map(d=>d.content),"search_document");
  if(!vectors||vectors.some(v=>v.length!==q[0].length))return fallback;
  return hybridRank(query,candidates,q[0],vectors);
 }catch{return fallback;}
}
