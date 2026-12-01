import "server-only";
import {createAdminClient,writeUsageLog} from "../../utils/supabase/admin";
import {billingAvailability} from "../billing/server";
import {isCoreOwnerId} from "./permissions";
import {hasOwnerChatAccess,reserveOwnerChat,reportedCost} from "./budget";
import {routeModel,noteUnexpectedFreeCost,noteFreeRateLimit} from "./model-router";
import {OPENROUTER_BASE} from "./free-catalog";
import {readSseData} from "./sse-data";
import {settleKnownCost,paidRejectionCost} from "./credit-settlement";
import {fetchUntilHeaders} from "./provider-timeout";
import {BENCHMARK_BUDGET,BENCHMARK_CALLS,BENCHMARK_MAX_OUTPUT,outputRate,type BenchmarkInput} from "./model-benchmark-policy";

const table="nexus_model_benchmark_grants";
async function grantRow(owner:string){
 if(!isCoreOwnerId(owner))throw Error("unauthorized");
 const {data,error}=await createAdminClient().from(table).select("grant_id,expires_at,calls,reserved_microusd,remote_allowed").eq("owner_id",owner).maybeSingle();
 if(error)throw Error("benchmark_store_unavailable");
 return data;
}
export async function modelBenchmarkStatus(owner:string){
 const row=await grantRow(owner);
 return {active:!!row&&Date.parse(row.expires_at)>Date.now(),expiresAt:row?.expires_at??null,calls:row?.calls??0,remainingCalls:row?Math.max(0,BENCHMARK_CALLS-row.calls):0,reservedMicrousd:row?.reserved_microusd??0,remainingMicrousd:row?Math.max(0,BENCHMARK_BUDGET-row.reserved_microusd):0,remoteAllowed:row?.remote_allowed===true};
}
export async function changeModelBenchmarkGrant(owner:string,enabled:boolean,remote=false){
 if(!isCoreOwnerId(owner))return false;
 if(enabled){
  if(!await hasOwnerChatAccess(owner))return false;
  const {data,error}=await createAdminClient().rpc("nexus_begin_model_benchmark",{p_owner:owner,p_grant:crypto.randomUUID(),p_remote:remote});
  return !error&&data===true;
 }
 const {error}=await createAdminClient().from(table).update({expires_at:new Date(0).toISOString(),remote_allowed:false}).eq("owner_id",owner);
 return !error;
}
export async function runModelBenchmark(owner:string,input:BenchmarkInput,remote:boolean){
 const started=Date.now();
 if(!isCoreOwnerId(owner)||!await hasOwnerChatAccess(owner))throw Error("owner_access_required");
 const grant=await grantRow(owner);
 if(!grant||Date.parse(grant.expires_at)<=Date.now()||(remote&&!grant.remote_allowed))throw Error("benchmark_grant_required");
 const paid=input.model!=="auto", key=process.env.OPENROUTER_API_KEY||process.env.AI_API_KEY;
 if(!key)throw Error("provider_not_configured");
 const remaining=BENCHMARK_BUDGET-Number(grant.reserved_microusd);
 const availability=paid?await billingAvailability(owner):null;
 if(paid&&(!availability?.budget||!availability.premiumModels.some(m=>m.id===input.model)||remaining<=0))throw Error("paid_model_unavailable");
 const route=await routeModel({base:OPENROUTER_BASE,key,requested:input.model,defaultId:"",query:input.prompt,images:0,inputTokens:Buffer.byteLength(JSON.stringify([{role:"user",content:input.prompt}]))+1024,maxCompletionTokens:BENCHMARK_MAX_OUTPUT,budget:paid?Math.min(remaining,availability!.budget!,30000):undefined,web:false,freeOnly:!paid});
 if((paid&&route.model.id!==input.model)||(!paid&&route.reserve!==0)||route.reserve>remaining||(paid&&route.reserve<=0))throw Error("model_or_budget_mismatch");
 const {data:claimed,error}=await createAdminClient().rpc("nexus_claim_model_benchmark",{p_owner:owner,p_grant:grant.grant_id,p_remote:remote,p_amount:route.reserve});
 if(error||claimed!==true)throw Error("benchmark_grant_limit");
 const requestId=crypto.randomUUID();
 if(!await reserveOwnerChat(owner,paid?requestId:null,route.reserve))throw Error("normal_quota_limit");
 const settle=async(cost:unknown)=>paid?await settleKnownCost(cost,async actual=>{
  const {error}=await createAdminClient().rpc("nexus_core_chat_settle",{p_request:requestId,p_actual:actual}).abortSignal(AbortSignal.timeout(2500));
  return {error};
 }):undefined;
 // Explicit revocation prevents new provider requests; already started requests still settle normally.
 const current=await grantRow(owner);
 if(!current||current.grant_id!==grant.grant_id||Date.parse(current.expires_at)<=Date.now()||(remote&&!current.remote_allowed)){
  await settle(0);throw Error("benchmark_revoked");
 }
 const routedAt=Date.now(),signal=AbortSignal.timeout(45000);
 let response:Response;
 try{
  response=await fetchUntilHeaders(s=>fetch(OPENROUTER_BASE+"/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json","X-Title":"NEXUS Benchmark"},signal:s,cache:"no-store",redirect:"error",body:JSON.stringify({model:route.model.id,messages:[{role:"user",content:input.prompt}],max_completion_tokens:route.maxCompletionTokens,stream:true,modalities:["text"],provider:{max_price:route.maxPrice,allow_fallbacks:false},usage:{include:true},...(route.model.supported.includes("temperature")?{temperature:0}:{})})}),signal);
 }catch{throw Error("provider_network_or_timeout");}
 if(!response.ok){
  await settle(paidRejectionCost(response.status));
  if(!paid&&response.status===429)noteFreeRateLimit(route.model.id);
  await response.body?.cancel().catch(()=>{});
  return {ok:false,requested:input.model,model:route.model.id,httpStatus:response.status,totalMs:Date.now()-started,reservedMicrousd:route.reserve};
 }
 let usage:any,first:number|undefined,reply="",done=false,finish:unknown,actualModel:string|undefined,failed=false;
 try{
  if(!response.body)throw Error("missing_body");
  for await(const frame of readSseData(response.body,131072)){
   if(frame==="[DONE]"){done=true;continue;}
   const p=JSON.parse(frame);
   if(typeof p.model==="string")actualModel=p.model;
   if(p.error){failed=true;break;}
   if(p.usage)usage=p.usage;
   if(p.choices?.[0]?.finish_reason)finish=p.choices[0].finish_reason;
   const delta=p.choices?.[0]?.delta?.content;
   if(typeof delta==="string"&&delta){first??=Date.now();reply+=delta;if(reply.length>32768)throw Error("output_limit");}
  }
 }catch{failed=true;}
 const ended=Date.now(),cost=done&&!failed?reportedCost(usage):undefined;
 const settlement=await settle(cost);
 const mismatch=actualModel!==route.model.id;
 const anomaly=typeof cost==="number"&&cost>route.reserve;
 // Unknown cost or provider anomaly stops additional paid benchmark calls; never infer a refund.
 if(anomaly||mismatch||(paid&&(cost===undefined||settlement!=="settled"))){
  await createAdminClient().from(table).update({expires_at:new Date(0).toISOString(),remote_allowed:false}).eq("owner_id",owner).eq("grant_id",grant.grant_id);
 }
 if(!paid&&anomaly)noteUnexpectedFreeCost(route.model.id);
 const tokenCount=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0?v:undefined;
 const inputTokens=tokenCount(usage?.prompt_tokens),outputTokens=tokenCount(usage?.completion_tokens);
 if(inputTokens!==undefined&&outputTokens!==undefined)await writeUsageLog({user_id:owner,model:route.model.id,provider:"OPENROUTER",feature:"benchmark",prompt_tokens:inputTokens,completion_tokens:outputTokens,cost_microusd:cost});
 return {ok:done&&!failed&&!mismatch&&!anomaly&&finish==="stop"&&!!reply&&(!paid||settlement==="settled"),requested:input.model,model:route.model.id,reply:reply.slice(0,32768),scope:"router_and_provider_no_chat_history_or_planner",routeMs:routedAt-started,firstTokenMs:first===undefined?undefined:first-started,providerFirstTokenMs:first===undefined?undefined:first-routedAt,totalMs:ended-started,providerMs:ended-routedAt,inputTokens,outputTokens,tokensPerSecond:outputRate(outputTokens,first,ended),costMicrousd:cost,reservedMicrousd:route.reserve,finishReason:typeof finish==="string"?finish:undefined,settlement,modelVerified:!mismatch,costAnomaly:anomaly};
}
