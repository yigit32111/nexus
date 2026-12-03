import {randomUUID} from "node:crypto";
import {alpha4CanaryAccountAllowed} from "../../../../lib/core/alpha4-canary";
import {isCoreOwnerId} from "../../../../lib/core/permissions";
import {createClient} from "../../../../utils/supabase/server";
import {createAdminClient} from "../../../../utils/supabase/admin";
import {runClaimedKnowledgeJob} from "../../../../lib/core/knowledge-worker";
import {freeEmbeddingAvailable} from "../../../../lib/core/semantic-retrieval";
import {EMBEDDING_MODEL,EMBEDDING_DIMENSIONS} from "../../../../lib/core/embedding-compat";
import {OPENROUTER_BASE} from "../../../../lib/core/free-catalog";
import {embeddingRouting,sharedEmbeddingRateGate,readEmbeddingLimit} from "../../../../lib/core/embedding-rate-limit";
import {boundedText} from "../../../../lib/core/chat-web-research";
import {hasOwnerChatAccess,reserveOwnerChat,reserveRequest} from "../../../../lib/core/budget";
import {readJsonLimited} from "../../../../lib/core/request-guard";
import {FixedWindowRateGate} from "../../../../lib/core/fixed-window-rate-gate";
import {WorkGate,WorkCapacityError} from "../../../../lib/core/work-gate";
import {validSpecialOrigin} from "../../../../lib/providers/special-origin";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const rate=new FixedWindowRateGate(4,60000,500);
const capacity=new WorkGate(1);
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}});
/** Explicit, request-bound indexing. Never schedules background provider work. */
export async function POST(req:Request){
 if(process.env.NEXUS_DURABLE_KNOWLEDGE_ENABLED!=="true"||process.env.NEXUS_SEMANTIC_EMBEDDINGS!=="true")return reply({error:"disabled"},503);
 if(!validSpecialOrigin(req,{NEXT_PUBLIC_APP_URL:process.env.NEXT_PUBLIC_APP_URL,RENDER_EXTERNAL_URL:process.env.RENDER_EXTERNAL_URL}))return reply({error:"invalid_origin"},403);
 const key=process.env.NEXUS_EMBEDDING_KEY;
 if(!key)return reply({error:"disabled"},503);
 try{
  const auth=await createClient();
  const {data:{user},error:authError}=await auth.auth.getUser();
  if(authError||!user||user.is_anonymous===true)return reply({error:"unauthorized"},401);
  if(!isCoreOwnerId(user.id)&&process.env.NEXUS_DURABLE_KNOWLEDGE_ALL_USERS!=="true"&&!alpha4CanaryAccountAllowed(process.env,user.id))return reply({error:"disabled"},503);
  if(req.headers.get("X-Nexus-Knowledge-Account")!==user.id)return reply({error:"account_changed"},409);
  if(!rate.allow(user.id))return reply({error:"rate_limited"},429);
  const body=await readJsonLimited(req,1024,3000);
  if(!body.ok)return reply({error:"invalid_request"},body.status);
  const gemId=body.value.gemId;
  if(Object.keys(body.value).length!==1||typeof gemId!=="string"||!/^[A-Za-z0-9-]{1,100}$/.test(gemId))return reply({error:"invalid_request"},400);
  const userId=user.id;
  return await capacity.run(async()=>{
   const signal=AbortSignal.any([req.signal,AbortSignal.timeout(25000)]);
   // Consent must be saved to the verified account, not just asserted in a request body.
   const {data:prefs,error:prefsError}=await auth.from("nexus_user_settings").select("prefs").eq("user_id",userId).abortSignal(signal).maybeSingle();
   if(prefsError||prefs?.prefs?.semanticEmbeddings!==true||signal.aborted)return reply({error:"consent_required"},403);
   if(sharedEmbeddingRateGate.current())return reply({error:"rate_limited"},429);
   const headers={Authorization:"Bearer "+key,"Content-Type":"application/json"};
   const catalog=await fetch(OPENROUTER_BASE+"/embeddings/models",{headers,cache:"no-store",redirect:"error",signal});
   if(catalog.status===429){sharedEmbeddingRateGate.block(await readEmbeddingLimit(catalog));return reply({error:"rate_limited"},429);}
   if(!catalog.ok){void catalog.body?.cancel().catch(()=>{});return reply({error:"catalog_unavailable"},503);}
   if(!freeEmbeddingAvailable(JSON.parse(await boundedText(catalog,2000000))))return reply({error:"catalog_unavailable"},503);
   const db=createAdminClient();
   const owner=await hasOwnerChatAccess(userId);
   const {error:prepareError}=await db.rpc("nexus_knowledge_prepare_scope",{p_user:userId,p_gem:gemId}).abortSignal(signal);
   if(prepareError||signal.aborted)return reply({error:"queue_unavailable"},503);
   const token=randomUUID();
   const {data,error}=await db.rpc("nexus_knowledge_claim",{p_user:userId,p_gem:gemId,p_token:token}).abortSignal(signal);
   if(error||!Array.isArray(data)||data.length>1)return reply({error:"queue_unavailable"},503);
   if(!data.length)return reply({status:"empty",batches:0});
   const row=data[0];
   if(typeof row?.doc_id!=="string"||typeof row?.source_hash!=="string"||! /^[a-f0-9]{64}$/.test(row.source_hash))return reply({error:"queue_unavailable"},503);
   const claim={userId,gemId,docId:row.doc_id,sourceHash:row.source_hash,token};
   const params={p_user:userId,p_gem:gemId,p_doc:claim.docId,p_hash:claim.sourceHash,p_token:token};
   const result=await runClaimedKnowledgeJob(claim,{
    consent:async(_claim,s)=>{
     const {data,error}=await db.rpc("nexus_knowledge_active",params).abortSignal(s);
     return !error&&data===true;
    },
    load:async(_claim,s)=>{
     // Use the user's RLS client for raw source content.
     const {data,error}=await auth.from("nexus_gem_docs").select("id,user_id,gem_id,file_name,content").eq("id",claim.docId).eq("user_id",userId).eq("gem_id",gemId).abortSignal(s).maybeSingle();
     return !error&&data?{id:data.id,userId:data.user_id,gemId:data.gem_id,fileName:data.file_name,content:data.content}:null;
    },
    status:async(_claim,hashes,s)=>{
     const {data,error}=await db.rpc("nexus_gem_passage_status_v4",{p_user:userId,p_gem:gemId,p_hashes:hashes}).abortSignal(s);
     if(error||!Array.isArray(data))throw Error("index_unavailable");
     return data;
    },
    reserve:async(_claim,s)=>!s.aborted&&!sharedEmbeddingRateGate.current()&&await (owner?reserveOwnerChat(userId,null,0):reserveRequest(userId,"chat",0)),
    embed:async(texts,s)=>{
     if(s.aborted||sharedEmbeddingRateGate.current())return null;
     const response=await fetch(OPENROUTER_BASE+"/embeddings",{method:"POST",headers,signal:s,cache:"no-store",redirect:"error",body:JSON.stringify({model:EMBEDDING_MODEL,input:texts,input_type:"search_document",dimensions:EMBEDDING_DIMENSIONS,encoding_format:"float",provider:embeddingRouting})});
     if(response.status===429){sharedEmbeddingRateGate.block(await readEmbeddingLimit(response));return null;}
     if(!response.ok){void response.body?.cancel().catch(()=>{});return null;}
     return JSON.parse(await boundedText(response,1500000));
    },
    write:async(_claim,batch,vectors,s)=>{
     const {data,error}=await db.rpc("nexus_knowledge_write_batch",{...params,p_rows:batch.map((p,i)=>({passage_index:p.index,content_hash:p.hash,embedding:JSON.stringify(vectors[i])}))}).abortSignal(s);
     return !error&&data===true;
    },
    finish:async(_claim,completed)=>{
     const {data,error}=await db.rpc("nexus_knowledge_finish",{...params,p_completed:completed}).abortSignal(AbortSignal.timeout(3000));
     return !error&&data===true;
    }
   },signal);
   // Never expose source identifiers, contents, vectors, token or provider response.
   return reply({status:result.completed?"completed":result.settled?"blocked":"uncertain",batches:result.batches});
  });
 }catch(error){return error instanceof WorkCapacityError?reply({error:"busy"},503):reply({error:"unavailable"},503);}
}
