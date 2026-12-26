import {cosine} from "../core/semantic-retrieval.ts";
export type SpecialRequest={kind:"speech";text:string}|{kind:"knowledge";query:string;documents:string[]};
export const SPEECH_MODEL="gpt-4o-mini-tts";
export const EMBEDDING_MODEL="text-embedding-3-small";
const BASE="https://api.openai.com/v1";
const DIMENSIONS=256;
export function parseSpecialRequest(raw:unknown):SpecialRequest|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const v=raw as Record<string,unknown>;
 const text=(x:unknown,max:number)=>typeof x==="string"&&x.trim().length>0&&x.length<=max?x.trim():null;
 if(v.kind==="speech"&&Object.keys(v).length===2){
  const value=text(v.text,600);return value?{kind:"speech",text:value}:null;
 }
 if(v.kind==="knowledge"&&Object.keys(v).length===3&&Array.isArray(v.documents)&&v.documents.length>=1&&v.documents.length<=8){
  const query=text(v.query,400),documents=v.documents.map(d=>text(d,600));
  return query&&documents.every((d):d is string=>d!==null)?{kind:"knowledge",query,documents}:null;
 }
 return null;
}
export function reservationFor(kind:SpecialRequest["kind"]){
 // Conservative fixed holds in micro-USD, not a provider invoice.
 // No automatic refunds or retries, even on ambiguous network failures.
 return kind==="speech"?100000:2000;
}
async function boundedBytes(response:Response,limit:number){
 const reader=response.body?.getReader();if(!reader)throw Error("provider_body");
 const parts:Uint8Array[]=[];let size=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){void reader.cancel().catch(()=>{});throw Error("provider_body_limit");}parts.push(value);}
  return Buffer.concat(parts);
 }finally{reader.releaseLock();}
}
export function rankEmbeddingResults(raw:unknown,documents:string[]){
 const value=raw as {model?:unknown;data?:unknown}|null;
 if(value?.model!==EMBEDDING_MODEL||!Array.isArray(value.data)||value.data.length!==documents.length+1)return null;
 const vectors:number[][]=Array.from({length:documents.length+1},()=>[]);
 for(const row of value.data){
  const i=row?.index,v=row?.embedding;
  if(!Number.isInteger(i)||i<0||i>=vectors.length||vectors[i].length||!Array.isArray(v)||v.length!==DIMENSIONS||!v.every((n:unknown)=>typeof n==="number"&&Number.isFinite(n)&&Math.abs(n)<=100)||!v.some((n:number)=>n!==0))return null;
  vectors[i]=v;
 }
 return documents.map((text,index)=>({text,similarity:Math.round(cosine(vectors[0],vectors[index+1])*10000)/10000})).sort((a,b)=>b.similarity-a.similarity).slice(0,4);
}
export async function runSpecial(request:SpecialRequest,key:string,signal:AbortSignal,fetcher:typeof fetch=fetch,onTokens?:(tokens:number)=>void){
 const speech=request.kind==="speech";
 const response=await fetcher(BASE+(speech?"/audio/speech":"/embeddings"),{
  method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},redirect:"error",cache:"no-store",
  signal:AbortSignal.any([signal,AbortSignal.timeout(25000)]),
  body:JSON.stringify(request.kind==="speech"?{model:SPEECH_MODEL,input:request.text,voice:"alloy",response_format:"mp3"}:{model:EMBEDDING_MODEL,input:[request.query,...request.documents],dimensions:DIMENSIONS,encoding_format:"float"})
 });
 if(!response.ok){void response.body?.cancel().catch(()=>{});return {ok:false as const,status:response.status===429?429:502};}
 if(speech){
  if(!/^audio\/(?:mpeg|mp3)(?:;|$)/i.test(response.headers.get("content-type")||"")){void response.body?.cancel().catch(()=>{});return {ok:false as const,status:502};}
  const bytes=await boundedBytes(response,2*1024*1024);
  if(!bytes.length)return {ok:false as const,status:502};
  return {ok:true as const,kind:"speech" as const,audio:bytes.toString("base64")};
 }
 const raw=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(await boundedBytes(response,512*1024)));
 if(request.kind!=="knowledge")return {ok:false as const,status:502};
 const matches=rankEmbeddingResults(raw,request.documents);
 const tokens=raw?.usage?.total_tokens;
 if(matches&&Number.isSafeInteger(tokens)&&tokens>0&&tokens<=1000000)onTokens?.(tokens);
 return matches?{ok:true as const,kind:"knowledge" as const,matches}:{ok:false as const,status:502};
}
