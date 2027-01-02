import {recordAttempt} from "../../core/routing-window";
import {fail} from "../route-error";
import {remainingTime} from "../job-limits";
import {reserveCompletion, permitsDispatch, zeroPriceCeiling} from "../reservation-policy";
import {requestProviderCompletion, providerCompletionTimeout} from "../provider-request";
import {providerRejection, inspectProviderRateLimit, canRetryAutoRejection, incompatibleEndpoint, type ProviderRateLimit} from "../provider-rejection";
import {paidRejectionCost} from "../../core/credit-settlement";
import {NextResponse} from "next/server";
import {distributedDefinitionAllowed} from "../../core/distributed-cache-envelope";
import {distributedResponseCache} from "../../core/distributed-response-cache";
import {privateResponseCache, responseCacheEligible, cachedChatResponse, lazyResponseCache} from "../../core/private-response-cache";
import {equivalentPayload} from "../../core/cache-equivalence";
import {observeModelHealth} from "../../core/persistent-model-health";
import {canRetryFreeModel} from "../../core/chat-profiles";
import {routeModel, noteFreeRateLimit} from "../../core/model-router";
import {MAX_CHAT_REQUEST_MICROUSD} from "../../core/model-policy";
import {reserveRequest, reserveOwnerChat} from "../../core/budget";
import type {ChatInput} from "./validation";
import type {ChatPlan} from "./planning";
import type {ChatContext} from "./context";
import type {ModelAccess} from "./access";
import type {ChatSelection} from "./routing";

export async function runChatInference(
  input: ChatInput,
  plan: ChatPlan,
  context: ChatContext,
  access: ModelAccess,
  selection: ChatSelection,
) {
  const {req, requestStarted, user, body, latestUserQuery, attachments, preferences, projectId, model} = input;
  const {refinement, linkRequest, intelligence, key, ownerChat, definition, research, plannerMode, plannerMs, plannerModel} = plan;
  const {messages, nativeClips, gemId, isLiveVoice, systemPrompt, gemInstruction, memoryMode, temperature, comparison} = context;
  const {base, paidChoice, giftChoice, complimentary, paidBudget, wantStream, settle, reservations} = access;
  const {freeSearchReserved, systemMessage, textOnly, automatic, routing, autoRecovery, first} = selection;
  const {stageMs, timed, addStage} = input.timings;

  let effectiveModel = model;

  let providerStarted=0;
  let effectiveRoute=first;
  const outputDiagnostics=(finishReason:unknown)=>({allocatedTokens:effectiveRoute.maxCompletionTokens,
    reservedMicrousd:effectiveRoute.reserve,limitReason:effectiveRoute.limitReason,
    deadlineMs:Math.min(providerCompletionTimeout(effectiveRoute.maxCompletionTokens),remainingTime(req,providerStarted)),finishReason});
  async function complete(route: Awaited<ReturnType<typeof routeModel>>,retry=false) {
    if(req.signal.aborted)throw new Error("CORE_CANCELLED_BEFORE_DISPATCH");
    // Independent last check: never reserve or dispatch a model request over the cap.
    if(!permitsDispatch(automatic,paidChoice,route))return null;
    if(!paidChoice&&!zeroPriceCeiling(route.maxPrice))return null;
    const requestCap=paidChoice?paidBudget:MAX_CHAT_REQUEST_MICROUSD;
    if(requestCap===undefined||!Number.isSafeInteger(route.reserve)||route.reserve<0||route.reserve>requestCap)return null;
    const reservationStarted=Date.now();
    const reserved=await reserveCompletion({ownerChat,giftChoice,paidChoice,complimentary,freeSearchReserved,retry},reservations(route));
    addStage("completionReserve",Date.now()-reservationStarted);
    if(!reserved)return null;
    // The provider has not been called for this reservation. Only here is zero cost certain.
    if(req.signal.aborted){
      if(paidChoice)await settle(0);
      throw new Error("CORE_CANCELLED_BEFORE_DISPATCH");
    }
    effectiveModel = route.model.id;
    effectiveRoute=route;
    providerStarted=Date.now();
    const completionTimeout=Math.min(providerCompletionTimeout(route.maxCompletionTokens),remainingTime(req,providerStarted));
    if(completionTimeout<=0){
      if(paidChoice)await settle(0);
      throw new Error("CORE_CANCELLED_BEFORE_DISPATCH");
    }
    const providerResponse=await requestProviderCompletion({
      base,key,referer:process.env.NEXT_PUBLIC_APP_URL||"https://nexus-ifn5.onrender.com",
      fastFallback:route.hasFallback&&wantStream&&autoRecovery&&!paidChoice&&!retry&&!attachments.length&&!research&&!linkRequest&&routing.inputTokens<=4096&&intelligence.thinking!=="deep",
      route,messages:[systemMessage,...messages],temperature,stream:wantStream,
      signal:paidChoice?AbortSignal.timeout(completionTimeout):AbortSignal.any([req.signal,AbortSignal.timeout(completionTimeout)]),
    }).catch(error=>{
      if(!automatic||paidChoice||req.signal.aborted)throw error;
      if(error instanceof TypeError||error?.name==="TimeoutError")return new Response(null,{status:503});
      throw error;
    });
    stageMs.providerHeaders=Math.max(0,Date.now()-providerStarted);
    if(!req.signal.aborted&&canRetryFreeModel(providerResponse.status)){
      recordAttempt(route.model.id,{latency:stageMs.providerHeaders,kind:"rejection",ok:false,decision:route.decision,fallback:retry,bytes:0});
    }
    return providerResponse;
  }

  const contribution = input.contribution && !plan.research && !linkRequest && !refinement && !selection.webSources.length && !context.ragSources.length
    ? await import("../../cache/contributions").then(({prepareContribution})=>prepareContribution(input,first.model.id,wantStream,context.hasPersonalContext)).catch(()=>undefined)
    : undefined;
  if(contribution instanceof Response)return contribution;
  const cacheEligible=responseCacheEligible({optIn:!!definition&&!refinement&&intelligence.exactCache&&preferences.skipResponseCache!==true,paid:paidChoice,research:Boolean(research||linkRequest),attachments:attachments.length>0,project:Boolean(projectId),gem:Boolean(gemId||gemInstruction),live:isLiveVoice,comparison,memoryOff:memoryMode==="off",singleQuestion:body.messages.filter((m:any)=>m?.role==="user").length===1,customPrompt:Boolean(systemPrompt)});
  const responseCacheKey=cacheEligible?privateResponseCache.key(user.id,JSON.stringify([first.model.id,equivalentPayload(textOnly,latestUserQuery),temperature,first.maxCompletionTokens])):undefined;
  // Shared cache is narrower than the existing local cache: explicitly opted in,
  // no anonymous accounts, only isolated public textbook questions.
  const sharedCache=responseCacheKey&&user.is_anonymous!==true&&preferences.responseCache===true&&preferences.codeExecution!==true&&preferences.thinkingMode!=="deep"?lazyResponseCache(()=>distributedDefinitionAllowed(latestUserQuery,body.messages)?distributedResponseCache(process.env,user.id,responseCacheKey,req.signal):undefined):undefined;
  if(responseCacheKey){
    const hit=privateResponseCache.get(responseCacheKey)??await sharedCache?.get();
    input.timings.observation.lookup(hit!==undefined);
    if(hit!==undefined){
      if(!(await (ownerChat?reserveOwnerChat(user.id,null,0):reserveRequest(user.id,"chat",0))))return fail("İstek sınırına ulaşıldı. Kullanım limitlerini kontrol et.",429);
      return cachedChatResponse(hit,first.model.id,wantStream,Date.now()-requestStarted,{plannerMode,plannerMs,plannerModel,stageMs});
    }
  }
  let attemptStarted=Date.now();
  let response = await complete(first);
  let rateLimit:ProviderRateLimit|undefined;
  let rateLimitNoted=false;
  // Classify 429 before routing: a shared/unknown account limit must not
  // cause another request. Explicit upstream model congestion may use one
  // different eligible zero-priced model with a fresh quota reservation.
  if(response?.status===429&&!paidChoice&&automatic&&!comparison&&!req.signal.aborted){
    rateLimit=await inspectProviderRateLimit(response,req.signal);
    await noteFreeRateLimit(first.model.id,rateLimit.wait,rateLimit.scope);
    rateLimitNoted=true;
    console.info("NEXUS AUTO RATE LIMIT",{scope:rateLimit.scope,model:first.model.id});
  }
  let incompatible=Boolean(automatic&&!paidChoice&&response&&await incompatibleEndpoint(response,req.signal));
  if(!req.signal.aborted&&(incompatible||rateLimit?.scope==="model")){
    recordAttempt(first.model.id,{latency:stageMs.providerHeaders??0,kind:"rejection",ok:false,decision:first.decision,fallback:false,bytes:0});
  }
  if(response&&!response.ok&&(canRetryFreeModel(response.status)||incompatible)&&!req.signal.aborted)await observeModelHealth(first.model.id,false,Date.now()-attemptStarted);
  // Retry only an eligible zero-priced Auto model, before any response is streamed.
  if(!nativeClips.length&&response && !response.ok && canRetryAutoRejection(response.status,rateLimit,{paid:paidChoice,automatic,comparison,aborted:req.signal.aborted},incompatible)){
    const alternative=await timed("routing",()=>routeModel({...routing,exclude:first.model.id})).catch(()=>null);
    if(zeroPriceCeiling(alternative?.maxPrice)&&alternative&&alternative.model.id!==first.model.id&&alternative.reserve===0&&Object.values(alternative.maxPrice).every(v=>v===0)){
      const firstAttemptStarted=attemptStarted;
      const firstEffectiveModel=effectiveModel;
      const firstEffectiveRoute=effectiveRoute;
      const firstProviderStarted=providerStarted;
      const firstProviderHeaders=stageMs.providerHeaders;
      attemptStarted=Date.now();
      const retry=await complete(alternative,true).catch(()=>null);
      if(!retry){effectiveModel=firstEffectiveModel;effectiveRoute=firstEffectiveRoute;attemptStarted=firstAttemptStarted;providerStarted=firstProviderStarted;stageMs.providerHeaders=firstProviderHeaders;}
      if(retry)incompatible=await incompatibleEndpoint(retry,req.signal);
      if(retry&&incompatible&&!req.signal.aborted)recordAttempt(alternative.model.id,{latency:stageMs.providerHeaders??0,kind:"rejection",ok:false,decision:alternative.decision,fallback:true,bytes:0});
      if(retry&&!retry.ok&&(canRetryFreeModel(retry.status)||incompatible)&&!req.signal.aborted)await observeModelHealth(alternative.model.id,false,Date.now()-attemptStarted);
      if(retry){void response.body?.cancel().catch(()=>{});response=retry;rateLimit=undefined;rateLimitNoted=false;}
      if(retry)console.info("NEXUS AUTO ALTERNATIVE",{model:alternative.model.id,status:retry.status});
    }
  }
  if (!response && paidChoice && !complimentary) return fail("Bu istek için Pro bakiyesi yetersiz veya kullanım limitine ulaşıldı. Auto ile devam edebilirsin.",402);
  if (!response) return fail(paidChoice
    ? "İstek veya model kullanım sınırına ulaşıldı. Daha kısa bir yanıt, Auto veya daha ekonomik bir model dene."
    : "İstek sınırına ulaşıldı. Kullanım limitlerini kontrol et.",429);
  if (!response.ok) {
    if(paidChoice)await settle(paidRejectionCost(response.status));
    const rejection=await providerRejection(response,{paid:paidChoice,model:effectiveModel,noteRateLimit:noteFreeRateLimit,rateLimit,alreadyNoted:rateLimitNoted});
    const recoverable = autoRecovery && (response.status===429 || incompatible || canRetryFreeModel(response.status));
    return NextResponse.json({...rejection.body,code:recoverable?"auto_unavailable":rejection.body.code},{status:rejection.status,headers:rejection.headers});
  }

  if(!paidChoice)input.trial.dispatched();
  return {
    providerStarted, effectiveRoute, effectiveModel, outputDiagnostics, responseCacheKey, sharedCache, response, contribution,
  };
}

export type ChatInference = Exclude<Awaited<ReturnType<typeof runChatInference>>, Response>;
