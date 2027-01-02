import {answerCorrection,answerPolicy} from "../../core/answer-quality";
import {recordAttempt} from "../../core/routing-window";
import {observeRetrieval} from "../retrieval-metrics";
import {verifyClaims} from "../../core/research-quality";
import {persistChatUsage} from "./persistence";
import {classifyChatCompletion} from "../completion-policy";
import {newProviderStreamState, consumeProviderStream} from "../provider-stream";
import {reviewResearchAnswer} from "../../core/research-grounding";
import {NextResponse} from "next/server";
import {persistStreamEffects} from "../stream-finalization";
import {privateResponseCache} from "../../core/private-response-cache";
import {observeModelHealth} from "../../core/persistent-model-health";
import {responseMetrics} from "../../core/response-metrics";
import {estimateTokens} from "../../nexus-utils";
import {reportedCost} from "../../core/budget";
import type {ChatInput} from "./validation";
import type {ChatPlan} from "./planning";
import type {ChatContext} from "./context";
import type {ModelAccess} from "./access";
import type {ChatSelection} from "./routing";
import type {ChatInference} from "./inference";

export async function respondToChat(
  input: ChatInput,
  plan: ChatPlan,
  context: ChatContext,
  access: ModelAccess,
  selection: ChatSelection,
  inference: ChatInference,
) {
  const {req, requestStarted, latestUserQuery} = input;
  const {greeting, intelligence, plannerMode, plannerMs, plannerModel, plannerFailure} = plan;
  const {knowledge, ragSources, isLiveVoice, compact} = context;
  const {paidChoice, wantStream, settle, checkUnexpectedCost, costWarning} = access;
  const {webSources, researchPasses, sourceCacheHit, compressedChars, searchMode, responseHeaders, promptTokensEst, first} = selection;
  const {providerStarted, effectiveRoute, effectiveModel, outputDiagnostics, responseCacheKey, sharedCache, response} = inference;
  const {stageMs, timed, observation} = input.timings;

  const record=(ok:boolean,latency:number,kind:"first"|"total",cost?:number)=>{
    if(!req.signal.aborted)recordAttempt(effectiveModel,{ok,latency,kind,cost,decision:effectiveRoute.decision,fallback:effectiveModel!==first.model.id,bytes:compact.savedBytes});
  };
  const feature = isLiveVoice ? "live" : ragSources.length ? "rag" : "chat";
  const metrics = {
    webSourceCount: webSources.length, searchMode, researchPasses, sourceCacheHit, compressedChars,
    historySavedBytes: compact.savedBytes, thinkingMode: intelligence.thinking, plannerMode,
    plannerMs, plannerModel, plannerFailure, stageMs, knowledge,
  };

  // Review sensitive answers before any fragment reaches the client. The
  // provider's actual completion still drives accounting and settlement.
  const policy=answerPolicy(latestUserQuery);
  const buffer=webSources.length>0||policy.review;
  const checkAnswer=(text:string,outcome:{cacheable:boolean;healthy:boolean})=>{
    const correction=answerCorrection(latestUserQuery,text);
    if(correction){
      outcome.cacheable=false;
      outcome.healthy=false;
    }
    return correction;
  };
  const reviewed=(text:string)=>{
    const result=reviewResearchAnswer(text,webSources,latestUserQuery);
    if(!plan.research?.mode||!webSources.length)return result;
    const started=performance.now();
    const claims=verifyClaims(result,webSources);
    observeRetrieval({kind:"citation",ms:performance.now()-started,candidates:claims.length,
      selected:claims.filter(c=>c.status==="SUPPORTED").length,conflicts:claims.filter(c=>c.conflicts.length).length});
    const conflicting=claims.flatMap(c=>c.conflicts);
    const en=plan.research.locale==="en";
    if(conflicting.length)return (en?"Potential conflicting evidence in sources ":"Şu kaynaklarda olası çelişki var ")+[...new Set(conflicting)].join(", ")+"."+"\n\n"+result;
    if(!claims.length||claims.some(c=>c.status!=="SUPPORTED"))return (en?"Some claims could not be verified from the excerpts.":"Bazı iddialar alıntılardan doğrulanamadı.")+"\n\n"+result;
    return result;
  };
  if (wantStream && response.body) {
    const encoder = new TextEncoder();

    let clientCancelled=false;
    async function writeStream(controller:ReadableStreamDefaultController<Uint8Array>) {
      // A cancelled client must not interrupt draining a charged provider response or settlement.
      const emit=(data:Uint8Array)=>{if(!clientCancelled)try{controller.enqueue(data);}catch{clientCancelled=true;}};
      const emitContent=(text:string)=>{
        emit(encoder.encode(`data: ${JSON.stringify({type:"content",text})}\n\n`));
        if(!clientCancelled)observation.content(text);
      };
      let firstTokenMs:number|undefined;

      emit(encoder.encode(`data: ${JSON.stringify({type:"response_model",model:effectiveModel})}\n\n`));
      if(!clientCancelled)observation.ready();
      if(webSources.length) emit(encoder.encode(`data: ${JSON.stringify({type:"web_sources",sources:webSources})}\n\n`));
      if (ragSources.length > 0) {
        emit(
          encoder.encode(
            `data: ${JSON.stringify({ type: "sources", sources: ragSources })}\n\n`
          )
        );
      }

      const providerState=newProviderStreamState();
      try {
        await consumeProviderStream(response.body!,providerState,{
          shouldStop:()=>clientCancelled&&!paidChoice,
          onReasoning:text=>{if(!greeting&&!policy.review)emit(encoder.encode(`data: ${JSON.stringify({type:"reasoning",text})}\n\n`));},
          onContent:text=>{
            if(firstTokenMs===undefined){firstTokenMs=Date.now()-requestStarted;stageMs.providerFirstContent=Math.max(0,Date.now()-providerStarted);}
            if(!buffer)emitContent(text);
          }
        });
      } finally {
        const {fullReply,providerUsage,finishReason,receivedDone}=providerState;
        stageMs.providerBody=Math.max(0,Date.now()-providerStarted);
        const settlement=paidChoice?await settle(reportedCost(providerUsage)):undefined;
        const costAnomaly=await checkUnexpectedCost(providerUsage,effectiveModel);
        const outcome=classifyChatCompletion({finishReason,streamed:true,receivedDone,clientCancelled,requestAborted:req.signal.aborted,costAnomaly,reportedCost:reportedCost(providerUsage),reply:fullReply,expectedModel:first.model.id,actualModel:effectiveModel,outputLimit:effectiveRoute.maxCompletionTokens,outputLimitReason:effectiveRoute.limitReason,paid:paidChoice});
        const observedLatency=firstTokenMs===undefined?stageMs.providerBody:Math.max(0,requestStarted+firstTokenMs-providerStarted);
        const correction=checkAnswer(fullReply,outcome);
        if(outcome.cacheable&&responseCacheKey)privateResponseCache.put(responseCacheKey,fullReply);
        const completionTokensEst = estimateTokens(fullReply);
        const notice=(costAnomaly?costWarning:undefined)||(settlement&&settlement!=="settled"?"Bu isteğin maliyet mutabakatı henüz doğrulanamadı; rezervasyon beklemede olabilir.":undefined)||outcome.notice;
        try {
          if(buffer&&fullReply){
            const text=correction??reviewed(fullReply);
            // Provider content is buffered during review. Report the first
            // content event separately from stageMs.providerFirstContent.
            firstTokenMs=Date.now()-requestStarted;
            emitContent(text);
          }
          emit(encoder.encode(`data: ${JSON.stringify({type:"completion_status",status:outcome.status})}\n\n`));
          if(notice)emit(encoder.encode(`data: ${JSON.stringify({type:"completion_notice",text:notice})}\n\n`));
          emit(
            encoder.encode(
              `data: ${JSON.stringify({
                type: "usage",
                usage: {
                  model: effectiveModel,
                  ...responseMetrics(providerUsage,promptTokensEst,completionTokensEst,{outputDiagnostics:outputDiagnostics(finishReason),costMicrousd:reportedCost(providerUsage),latencyMs:Date.now()-requestStarted,firstTokenMs,costAnomaly,...metrics}),
                },
              })}\n\n`
            )
          );
          emit(encoder.encode("data: [DONE]\n\n"));
        } catch { /* client disconnected */ }
        // A reader may release the stream after DONE while writes are still pending.
        const disconnected=clientCancelled||req.signal.aborted;
        if(outcome.recordHealth&&!disconnected)record(outcome.healthy,observedLatency,stageMs.providerFirstContent===undefined?"total":"first",reportedCost(providerUsage));
        // Emit final metrics before bounded telemetry I/O; still await persistence before closing.
        await persistStreamEffects({
          contribution:async()=>{
            if(inference.contribution && receivedDone && outcome.healthy && outcome.status==="complete" && !clientCancelled && !disconnected && !correction && (!paidChoice||settlement==="settled"))
              await inference.contribution(effectiveModel,buffer?reviewed(fullReply):fullReply);
          },
          cache:async()=>{if(outcome.cacheable&&!clientCancelled)await sharedCache?.put(fullReply);},
          health:async()=>{if(outcome.recordHealth&&!clientCancelled)await observeModelHealth(effectiveModel,outcome.healthy,observedLatency);},
          usage:()=>persistChatUsage(input, {
            model: effectiveModel, feature, usage: providerUsage,
            promptEstimate: promptTokensEst, completionEstimate: completionTokensEst,
            cost_microusd:reportedCost(providerUsage), generationId: providerState.generation.id,
          })
        });
        try { controller.close(); } catch { /* already closed */ }
        observation.finish(disconnected?"cancelled":outcome.status==="interrupted"?"error":"success");
      }
    }
    const stream = new ReadableStream<Uint8Array>({
      cancel(){clientCancelled=true;},
      start(controller){
        return writeStream(controller).catch(error=>{
          observation.finish("error");
          throw error;
        });
      },
    });

    responseHeaders.set("Content-Type", "text/event-stream; charset=utf-8");
    responseHeaders.set("Cache-Control", "no-store, no-transform");
    return new Response(stream, { headers: responseHeaders });
  }

  const payload = await response.json().catch(() => ({}));
  const observedLatency=Math.max(0,Date.now()-providerStarted);
  stageMs.providerBody=observedLatency;
  const costAnomaly=await checkUnexpectedCost(payload?.usage,effectiveModel);
  const choice = payload?.choices?.[0];
  const reply = typeof choice?.message?.content==="string"?choice.message.content.trim():"";
  const outcome=classifyChatCompletion({finishReason:choice?.finish_reason,providerError:Boolean(payload?.error),streamed:false,requestAborted:req.signal.aborted,costAnomaly,reportedCost:reportedCost(payload?.usage),reply,expectedModel:first.model.id,actualModel:effectiveModel,outputLimit:effectiveRoute.maxCompletionTokens,outputLimitReason:effectiveRoute.limitReason,paid:paidChoice});
  const correction=checkAnswer(reply,outcome);
  if(outcome.recordHealth)record(outcome.healthy,observedLatency,"total",reportedCost(payload?.usage));
  // The reservation already exists and provider usage is final. Settlement mutates
  // holds/balances; usage and health write separate telemetry records. Start them
  // together, but never return before settlement and telemetry have completed.
  // Missing cost remains held; the same settlement retry policy is unchanged.
  if(outcome.cacheable&&responseCacheKey)privateResponseCache.put(responseCacheKey,reply);
  const [settlement]=await Promise.all([
    paidChoice?settle(reportedCost(payload?.usage)):Promise.resolve(undefined),
    outcome.cacheable?sharedCache?.put(reply):undefined,
    outcome.recordHealth?timed("healthWrite",()=>observeModelHealth(effectiveModel,outcome.healthy,observedLatency)):Promise.resolve(),
    timed("usageLog",()=>persistChatUsage(input, {
      model: effectiveModel, feature, usage: payload?.usage,
      promptEstimate: promptTokensEst, completionEstimate: estimateTokens(reply),
      cost_microusd:reportedCost(payload?.usage), generationId: payload?.id,
    })),
  ]);
  const visible=correction??reviewed(reply);
  if(inference.contribution && outcome.healthy && outcome.status==="complete" && !correction && (!paidChoice||settlement==="settled"))
    await inference.contribution(effectiveModel,visible);
  const result=NextResponse.json({
    reply:visible,
    completionStatus:outcome.status,
    completionNotice: (costAnomaly?costWarning:undefined)||(settlement&&settlement!=="settled"?"Bu isteğin maliyet mutabakatı henüz doğrulanamadı; rezervasyon beklemede olabilir.":undefined)||outcome.notice,
    reasoning: greeting||policy.review?"":choice?.message?.reasoning || "",
    model: effectiveModel,
    usage:responseMetrics(payload?.usage,promptTokensEst,estimateTokens(reply),{outputDiagnostics:outputDiagnostics(choice?.finish_reason),costMicrousd:reportedCost(payload?.usage),latencyMs:Date.now()-requestStarted,costAnomaly,...metrics}),
    ragSources,
    webSources,
  }, { headers: responseHeaders });
  return observation.buffered(result,Boolean(reply),outcome.status==="interrupted",req.signal.aborted);
}
