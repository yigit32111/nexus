import "server-only";
import {createHash} from "node:crypto";
import {createAdminClient} from "../../utils/supabase/admin";
import {rankKnowledge} from "./knowledge-ranker";
import {freeEmbeddingAvailable,parseVectors} from "./semantic-retrieval";
import {OPENROUTER_BASE} from "./free-catalog";
import {boundedText} from "./chat-web-research";
const MODEL="nvidia/nemotron-3.5-embed-1b:free";
type Doc={id:string;fileName:string;content:string};
type Hit={doc_id:string;content_hash:string;similarity:number};
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
const vector=(v:number[])=>JSON.stringify(v);
export async function persistentKnowledge(args:{userId:string;gemId:string;query:string;docs:Doc[];signal:AbortSignal;reserve:()=>Promise<boolean>}){
 const {userId,gemId,query,docs}=args;
 const fallback=rankKnowledge(query,docs);
 const key=process.env.NEXUS_EMBEDDING_KEY;
 if(process.env.NEXUS_SEMANTIC_EMBEDDINGS!=="true"||!key||!query.trim()||!docs.length||args.signal.aborted)return fallback;
 const signal=AbortSignal.any([args.signal,AbortSignal.timeout(12000)]);
 try{
  const admin=createAdminClient();
  const headers={Authorization:"Bearer "+key,"Content-Type":"application/json"};
  const scope=docs.slice(0,120).map(d=>({...d,hash:hash(d.content)}));
  const [catalog,existing]=await Promise.all([
   fetch(OPENROUTER_BASE+"/embeddings/models",{headers,cache:"no-store",redirect:"error",signal}),
   admin.from("nexus_gem_vectors_v3").select("doc_id,content_hash").eq("user_id",userId).eq("gem_id",gemId).eq("model_id",MODEL).in("doc_id",scope.map(d=>d.id)).abortSignal(signal)
  ]);
  if(!catalog.ok||existing.error||!freeEmbeddingAvailable(JSON.parse(await boundedText(catalog,2000000))))return fallback;
  const indexed=new Map((existing.data||[]).map(r=>[r.doc_id,r.content_hash]));
  const missing=scope.filter(d=>indexed.get(d.id)!==d.hash).slice(0,8);
  async function embed(input:string[],input_type:"search_query"|"search_document"){
   if(signal.aborted||!await args.reserve().catch(()=>false))return null;
   const r=await fetch(OPENROUTER_BASE+"/embeddings",{method:"POST",headers,signal,cache:"no-store",redirect:"error",body:JSON.stringify({model:MODEL,input,input_type,dimensions:1024,encoding_format:"float",provider:{allow_fallbacks:false,max_price:{prompt:0,completion:0,request:0,image:0}}})});
   if(!r.ok)return null;
   const payload=JSON.parse(await boundedText(r,1500000));
   if(payload?.usage?.cost!==0)return null;
   const vectors=parseVectors(payload,input.length);
   return vectors?.every(v=>v.length===1024&&v.some(n=>n!==0))?vectors:null;
  }
  // Check the query endpoint first; do not transmit any document if it fails.
  const q=await embed([query.slice(0,1024)],"search_query");
  if(!q)return fallback;
  if(missing.length){
   const values=await embed(missing.map(d=>d.content.slice(0,12000)),"search_document");
   if(values&&!signal.aborted){
    const {error}=await admin.from("nexus_gem_vectors_v3").upsert(missing.map((d,i)=>({doc_id:d.id,user_id:userId,gem_id:gemId,content_hash:d.hash,model_id:MODEL,embedding:vector(values[i]),updated_at:new Date().toISOString()})),{onConflict:"doc_id,model_id"}).abortSignal(signal);
    if(error)return fallback;
   }
  }
  const {data,error}=await admin.rpc("nexus_match_gem_vectors_v3",{p_user:userId,p_gem:gemId,p_query:vector(q[0]),p_limit:12}).abortSignal(signal);
  if(error||!Array.isArray(data))return fallback;
  // Only passages present in the authenticated read, with matching content version.
  const allowed=new Map(scope.map(d=>[d.id,d]));
  const matches=(data as Hit[]).flatMap(h=>{
   const d=allowed.get(h.doc_id);
   if(!d||d.hash!==h.content_hash||!Number.isFinite(h.similarity)||h.similarity<0.45||h.similarity>1.00001)return [];
   const best=rankKnowledge(query,[d],1)[0];
   return [{fileName:d.fileName,content:best?.content??d.content.slice(0,1500)}];
  });
  const fused=new Map<string,{fileName:string;content:string;score:number}>();
  for(const list of [fallback,matches])list.forEach((d,i)=>{const id=JSON.stringify([d.fileName,d.content]);fused.set(id,{fileName:d.fileName,content:d.content,score:(fused.get(id)?.score||0)+1/(10+i)});});
  return [...fused.values()].sort((a,b)=>b.score-a.score).slice(0,4);
 }catch{return fallback;}
}
