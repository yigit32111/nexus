import "server-only";
import {randomUUID} from "node:crypto";
import {createAdminClient} from "../../utils/supabase/admin";
import {isCoreOwnerId} from "./permissions";
import {hasOwnerChatAccess,reserveOwnerChat} from "./budget";
import {billingAvailability} from "../billing/server";
import {OPENROUTER_BASE} from "./free-catalog";
import {routeModel} from "./model-router";
import {checkBenchmarkKey,dedicatedBenchmarkKey,HAIKU_BENCHMARK_MODEL,type KeyBudgetCheck} from "./benchmark-key-policy";
import {runHaikuBenchmark} from "./haiku-benchmark-runner";
import {fetchUntilHeaders} from "./provider-timeout";
import {settleKnownCost} from "./credit-settlement";
import {boundedText} from "./chat-web-research";
import type {BenchmarkCase} from "./model-benchmark";
const configured=()=>dedicatedBenchmarkKey(process.env);
export const paidBenchmarkConfigured=()=>configured()!==null;
type ProviderCheck=KeyBudgetCheck|{ok:false;reason:"key_rejected"|"provider_unavailable"};
async function currentKeyCheck(key:string):Promise<ProviderCheck>{
 try{
  const r=await fetch(OPENROUTER_BASE+"/key",{headers:{Authorization:"Bearer "+key,Accept:"application/json"},signal:AbortSignal.timeout(8000),redirect:"error",cache:"no-store"});
  if(!r.ok){await r.body?.cancel().catch(()=>{});return {ok:false,reason:r.status===401||r.status===403?"key_rejected":"provider_unavailable"};}
  return checkBenchmarkKey(JSON.parse(await boundedText(r,16384)));
 }catch{return {ok:false,reason:"provider_unavailable"};}
}
async function currentKeyBudget(key:string){
 const check=await currentKeyCheck(key);return check.ok?check.remainingMicrousd:null;
}
async function ownerBillingAllowed(owner:string){
 if(!isCoreOwnerId(owner)||!await hasOwnerChatAccess(owner))return false;
 const b=await billingAvailability(owner);
 return b.mode!=="test"&&!!b.budget&&b.premiumModels.some(m=>m.id===HAIKU_BENCHMARK_MODEL);
}
/** Read-only owner preflight. No inference, credentials or account details are returned. */
export async function paidBenchmarkPreflight(owner:string){
 if(!isCoreOwnerId(owner))return {ok:false as const,reason:"unauthorized"};
 const key=configured();
 if(!key)return {ok:false as const,reason:"disabled_or_key_not_dedicated"};
 if(!await hasOwnerChatAccess(owner))return {ok:false as const,reason:"owner_model_grant_missing"};
 const b=await billingAvailability(owner);
 if(b.mode==="test")return {ok:false as const,reason:"billing_test_mode"};
 if(!b.budget)return {ok:false as const,reason:"billing_budget_unavailable"};
 if(!b.premiumModels.some(m=>m.id===HAIKU_BENCHMARK_MODEL))return {ok:false as const,reason:"haiku_catalog_unavailable"};
 return currentKeyCheck(key);
}
export async function paidBenchmarkStatus(owner:string){
 if(!isCoreOwnerId(owner))throw Error("unauthorized");
 const db=createAdminClient();
 const {data,error}=await db.from("nexus_benchmark_grant_v1").select("expires_at,revoked_at,blocked").eq("owner_id",owner).maybeSingle();
 if(error)throw Error("benchmark_store_unavailable");
 const h=await db.from("nexus_benchmark_hold_v1").select("reserved_microusd,actual_microusd").eq("owner_id",owner).limit(24);
 if(h.error)throw Error("benchmark_store_unavailable");
 const holds=h.data??[],used=holds.reduce((s,r)=>s+Number(r.actual_microusd??r.reserved_microusd),0);
 return {configured:paidBenchmarkConfigured(),grantCreated:!!data,active:!!data&&!data.revoked_at&&!data.blocked&&Date.parse(data.expires_at)>Date.now(),expiresAt:data?.expires_at??null,blocked:!!data?.blocked,pending:holds.some(r=>r.actual_microusd===null),calls:holds.length,reservedOrSpentMicrousd:used,remainingMicrousd:Math.max(0,300000-used)};
}
export async function openPaidBenchmark(owner:string){
 const check=await paidBenchmarkPreflight(owner);
 if(!check.ok)return check;
 const {data,error}=await createAdminClient().rpc("nexus_benchmark_open_v1",{p_owner:owner});
 return !error&&data===true?{ok:true as const}:{ok:false as const,reason:error?"benchmark_store_unavailable":"campaign_already_created"};
}
export async function revokePaidBenchmark(owner:string){
 if(!isCoreOwnerId(owner))return false;
 const {data,error}=await createAdminClient().rpc("nexus_benchmark_revoke_v1",{p_owner:owner});
 return !error&&data===true;
}
export async function executePaidBenchmark(owner:string,test:BenchmarkCase){
 const key=configured();
 if(!key||!await ownerBillingAllowed(owner))return {error:"disabled_or_owner_quota"};
 const state=await paidBenchmarkStatus(owner);
 if(!state.active||state.pending||!state.remainingMicrousd)return {error:"grant_unavailable"};
 const providerRemaining=await currentKeyBudget(key);
 if(providerRemaining===null||providerRemaining<=0)return {error:"provider_key_limit_unverified"};
 const db=createAdminClient();
 const remaining=await db.rpc("nexus_core_owner_chat_remaining",{p_user:owner});
 if(remaining.error||!Number.isSafeInteger(Number(remaining.data))||Number(remaining.data)<=0)return {error:"core_budget_unavailable"};
 const route=await routeModel({base:OPENROUTER_BASE,key,requested:HAIKU_BENCHMARK_MODEL,defaultId:"",query:test.prompt,images:0,inputTokens:Buffer.byteLength(test.prompt)+1024,maxCompletionTokens:256,budget:Math.min(state.remainingMicrousd,providerRemaining,Number(remaining.data)),web:false,freeOnly:false});
 const requestId=randomUUID();
 async function settleBenchmark(cost:number){
  const r=await db.rpc("nexus_benchmark_settle_v1",{p_owner:owner,p_request:requestId,p_actual:cost}).abortSignal(AbortSignal.timeout(2500));
  return !r.error&&r.data===true;
 }
 return runHaikuBenchmark(test,route,{
  async reserve(amount){
   if(amount>providerRemaining!)return false;
   const h=await db.rpc("nexus_benchmark_reserve_v1",{p_owner:owner,p_request:requestId,p_case:test.id,p_amount:amount}).abortSignal(AbortSignal.timeout(3000));
   if(h.error||h.data!==true)return false;
   // If the ordinary quota definitively rejects, no provider call occurred. Ambiguous failures retain the hold.
   const accepted=await reserveOwnerChat(owner,requestId,amount);
   if(!accepted){await settleBenchmark(0);return false;}
   const active=await paidBenchmarkStatus(owner);
   if(!active.active){
    const result=await settleKnownCost(0,async actual=>db.rpc("nexus_core_chat_settle",{p_request:requestId,p_actual:actual}).abortSignal(AbortSignal.timeout(2500)));
    if(result==="settled")await settleBenchmark(0);
    return false;
   }
   return true;
  },
  async settle(cost){
   const result=await settleKnownCost(cost,async actual=>db.rpc("nexus_core_chat_settle",{p_request:requestId,p_actual:actual}).abortSignal(AbortSignal.timeout(2500)));
   return result==="settled"&&await settleBenchmark(cost);
  },
  async open(body,signal){
   return fetchUntilHeaders(s=>fetch(OPENROUTER_BASE+"/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json","X-Title":"NEXUS Benchmark"},body:JSON.stringify(body),signal:s,cache:"no-store",redirect:"error"}),signal);
  }
 });
}
