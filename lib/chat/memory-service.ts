import type {Prefs} from "../../types/nexus";
import {observeRetrieval,embeddingEstimate} from "./retrieval-metrics";
import {memoryTimeline} from "../workspace/memory-lifecycle";
import {parseStoredMemorySnapshot} from "../workspace/memory-snapshot";
import type {SupabaseClient} from "@supabase/supabase-js";
import {createAdminClient} from "../../utils/supabase/admin";
import {reserveRequest} from "../core/budget";
import {semanticMemory} from "../providers/openai-memory";
import {recallCloudMemory} from "../workspace/cloud-memory-recall";

type Input = {user:{id:string};query:string;signal:AbortSignal};

export async function cloudRecall({user,query,signal,bytes}:Input & {bytes:number}){
  const started=performance.now();
  const deadline=AbortSignal.timeout(2000);
  let outcome="no_match";
  try {
    const {data,error}=await createAdminClient().from("nexus_memory_snapshots").select("revision,records").eq("user_id",user.id)
      .abortSignal(AbortSignal.any([signal,deadline])).maybeSingle();
    if(error) outcome="read_error";
    if(!data||error||deadline.aborted||signal.aborted)return "";
    const result=recallCloudMemory(data,query,bytes);
    const records=parseStoredMemorySnapshot(data)?.records??[];
    const timeline=memoryTimeline(records);
    observeRetrieval({kind:"memory",ms:performance.now()-started,candidates:records.length,selected:result?result.split("\n").length:0,
      bytes:Buffer.byteLength(result),stale:timeline.filter(v=>v.status==="EXPIRED").length,conflicts:timeline.filter(v=>v.status==="SUPERSEDED").length});
    if(result)outcome="matched";
    return result;
  } catch {
    outcome="read_error";
    return "";
  } finally {
    if(!signal.aborted)console.info("NEXUS MEMORY RECALL",{outcome:deadline.aborted?"timeout":outcome});
  }
}

/** One account-scoped consent read for all memory paths. Missing settings
 * cannot authorize a cached client record or an optional paid embedder. */
export async function readMemorySettings(supabase:SupabaseClient,user:{id:string},signal:AbortSignal){
  const deadline=AbortSignal.timeout(3000);
  const budget=AbortSignal.any([signal,AbortSignal.timeout(2000)]);
  try{
    const {data,error}=await supabase.from("nexus_user_settings").select("user_id,prefs")
      .eq("user_id",user.id).abortSignal(budget).maybeSingle();
    if(error||budget.aborted||data?.user_id!==user.id||!data?.prefs||typeof data.prefs!=="object")return;
    return {account:user.id,prefs:data.prefs as Partial<Prefs>,budget:deadline};
  }catch{return;}
}

export async function hybridRecall({user,query,signal,data,current,key,fallback}:Input & {
  data:Awaited<ReturnType<typeof readMemorySettings>>;current:string;key:string;fallback:string;
}){
  if(!data||data.account!==user.id||signal.aborted)return "";
  const budget=AbortSignal.any([signal,data.budget]);
  try {
    if(!budget.aborted&&data.prefs.memoryMode==="hybrid"&&data.prefs.openaiMemory===true){
      return await semanticMemory({saved:data.prefs.memoryItems,current,query,key,signal:budget,
        observe:sample=>observeRetrieval({...sample,kind:"embedding",
          estimatedMicroUsd:embeddingEstimate(sample.tokens,process.env.NEXUS_EMBEDDING_MICRO_USD_PER_MILLION)}),
        reserve:cost=>reserveRequest(user.id,"chat",cost)});
    }
  } catch {
    // Optional ranking cannot block a normal chat.
  }
  return fallback;
}
