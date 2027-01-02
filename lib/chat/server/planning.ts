import {functionReply} from "../../workspace/function-reply";
import {planWorkMessage,wantsCurrentWeb} from "../../workspace/work-message";
import {standingIntent} from "../../core/league-table";
import {hostingQuery,referencesPrivateProject} from "../../core/research-scope";
import {researchNeed} from "../../core/research-plan";
import {fail} from "../route-error";
import {imageCreationPrompt, possibleIncompleteImageRequest, imageHandoffResponse} from "../tool-intent";
import {recordImageDispatch} from "../../providers/image-dispatch-telemetry";
import {isCoreOwnerId} from "../../core/permissions";
import {prepareChatAttachments} from "../../core/chat-attachments";
import {extractPdfText} from "../../core/pdf-text";
import {matchDetailFollowup} from "../../core/chat-web-research";
import {integratedResearchRequest} from "../../core/integrated-web-search";
import {requestedPageLinks, publicPageUrl} from "../../core/public-link-reader";
import {dataCountChartIntent, dataCountChartReply} from "../../core/data-count-chart";
import {localChatResponse} from "../../core/local-chat-response";
import {privateOwnerJoke} from "../../core/private-owner-joke";
import {productIntent, productAnswer} from "../../core/product-knowledge";
import {writeUsageLog} from "../../../utils/supabase/admin";
import {privatePlannerCache} from "../../core/private-response-cache";
import {definitionIntent} from "../../core/cache-equivalence";
import {isLocalAnswerRefinement, isContextualContinuation} from "../../core/answer-refinement";
import {contextualRoutingHint, routingTask} from "../../core/plans";
import {isolateGreeting, isolateCheckIn, skipGreetingPlanner} from "../../core/greeting-context";
import {automaticIntelligence} from "../../core/automatic-intelligence";
import {requestModelDecision, applyModelDecision, plannerInstruction, semanticPlannerInstruction, parseModelDecision, type PlannerFailure} from "../../core/model-intelligence";
import {estimateTokens} from "../../nexus-utils";
import {routeModel, getFreeCatalog, noteFreeRateLimit, noteUnexpectedFreeCost, notePlannerOutcome} from "../../core/model-router";
import {reserveRequest, reportedCost, hasOwnerChatAccess, reserveOwnerChat} from "../../core/budget";
import type {ChatInput} from "./validation";

export async function planChat(
  input: ChatInput,
) {
  const {req, user, body, latestUserQuery, attachments, preferences, projectId, model} = input;
  let {messages, lastUserIndex} = input;
  const {timed, addStage} = input.timings;

  const semanticImageRouting=body.semanticImageRouting===true&&lastUserIndex===messages.length-1&&!attachments.length&&body.comparison!==true&&preferences.liveVoice!==true&&preferences.webSearch!==true&&preferences.codeExecution!==true&&preferences.skipResponseCache!==true;
  // Defense in depth: outdated clients or direct chat callers cannot convert an
  // explicit image request into a billable text completion. No server-side
  // auto-dispatch here: the image endpoint retains all its authorization,
  // origin, account, budget and persistence checks.
  if(lastUserIndex===messages.length-1&&!attachments.length&&body.comparison!==true&&preferences.liveVoice!==true&&imageCreationPrompt(latestUserQuery)){
    if(semanticImageRouting&&latestUserQuery.length<=800)return imageHandoffResponse();
    recordImageDispatch("blocked","wrong_endpoint");
    return localChatResponse("Görsel isteği sohbet kanalına ulaştı; görsel oluşturulmadı. Sayfayı yenile ve isteği tekrar gönder.",body.stream!==false);
  }
  const plainWork=preferences.workspaceArea==="work"&&lastUserIndex===messages.length-1&&
    !attachments.length&&body.comparison!==true&&!projectId&&!preferences.gemId&&!preferences.gemInstruction&&
    !preferences.systemPrompt&&preferences.liveVoice!==true&&preferences.webSearch!==true&&preferences.codeExecution!==true;
  if(plainWork){
    const graph=functionReply(latestUserQuery);
    if(graph)return localChatResponse(graph,body.stream!==false);
  }
  // Explicit, authenticated, rate-limited local file-count chart. Never invokes a model.
  if(lastUserIndex===messages.length-1&&attachments.length===1&&model==="auto"&&
    body.comparison!==true&&!projectId&&!preferences.gemId&&!preferences.gemInstruction&&
    !preferences.systemPrompt&&preferences.liveVoice!==true&&preferences.webSearch!==true&&
    dataCountChartIntent(latestUserQuery)){
    const file=attachments[0];
    const format=file?.type==="text/csv"?"csv":file?.type==="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"?"xlsx":null;
    if(format){
      let bars:{label:string;value:number}[]=[];
      const parsed=await prepareChatAttachments(attachments,extractPdfText,value=>{bars=value;});
      if(!parsed.ok)return fail(parsed.error,parsed.status);
      return localChatResponse(dataCountChartReply(format,bars),body.stream!==false);
    }
  }
  // Static product FAQs: authenticated/rate-limited; no model dispatch or inference charges.
  const product=lastUserIndex===messages.length-1&&!attachments.length&&body.comparison!==true&&
    !projectId&&!preferences.gemId&&!preferences.gemInstruction&&!preferences.systemPrompt&&
    preferences.liveVoice!==true&&preferences.webSearch!==true&&preferences.thinkingMode!=="deep"&&preferences.codeExecution!==true
    ?productIntent(latestUserQuery):null;
  if(product)return localChatResponse(productAnswer(product),body.stream!==false);
  // Private, explicitly fictional owner-only response. Never enters shared caches or provider context.
  const privateJoke=isCoreOwnerId(user.id)&&lastUserIndex===messages.length-1&&messages.length===1&&
    !attachments.length&&body.comparison!==true&&!projectId&&!preferences.gemId&&!preferences.gemInstruction&&
    !preferences.systemPrompt&&preferences.liveVoice!==true&&preferences.webSearch!==true&&preferences.codeExecution!==true&&preferences.thinkingMode!=="deep"
    ?privateOwnerJoke(latestUserQuery,process.env.NEXUS_PRIVATE_OWNER_JOKE_JSON):null;
  if(privateJoke)return localChatResponse(privateJoke,body.stream!==false);
  const greetingScope={attachments:attachments.length>0,comparison:body.comparison===true,live:preferences.liveVoice===true,project:Boolean(body.projectId),gem:Boolean(preferences.gemId||preferences.gemInstruction),custom:typeof preferences.systemPrompt==="string"&&!!preferences.systemPrompt.trim(),web:preferences.webSearch===true,deep:preferences.thinkingMode==="deep",lastUser:lastUserIndex===messages.length-1};
  const checkIn=preferences.codeExecution!==true&&isolateCheckIn(latestUserQuery,greetingScope,messages);
  const greeting=isolateGreeting(latestUserQuery,greetingScope)||checkIn;
  const skipGreetingClassification=skipGreetingPlanner(latestUserQuery,{
    attachments:attachments.length>0,comparison:body.comparison===true,live:preferences.liveVoice===true,
    deep:preferences.thinkingMode==="deep",lastUser:lastUserIndex===messages.length-1,
  });
  // The selected provider and normal quota path stay intact; only irrelevant context is removed.
  if(greeting){messages=[messages[lastUserIndex]];lastUserIndex=0;}
  const continuation=!attachments.length&&body.comparison!==true&&preferences.liveVoice!==true&&preferences.webSearch!==true&&lastUserIndex===messages.length-1&&isContextualContinuation(messages);
  const standing=!attachments.length&&body.comparison!==true&&preferences.liveVoice!==true&&lastUserIndex===messages.length-1&&standingIntent(messages);
  const refinement=!standing&&(continuation||isLocalAnswerRefinement(messages.slice(0,lastUserIndex+1)));
  const routingHint=lastUserIndex===messages.length-1&&!greeting?contextualRoutingHint(messages,refinement):"";
  const scope={attachments:attachments.length>0,comparison:body.comparison===true,live:preferences.liveVoice===true,specialContext:Boolean(projectId||preferences.gemId||preferences.gemInstruction||preferences.systemPrompt||lastUserIndex!==messages.length-1),contextual:Boolean(projectId||preferences.gemId||preferences.gemInstruction||preferences.systemPrompt||lastUserIndex!==messages.length-1||messages.filter(m=>m.role==="user").length!==1||messages.some(m=>m.role==="assistant"))};
  const fallback=automaticIntelligence(latestUserQuery,{...preferences,intelligenceMode:"auto",multiStepResearch:false,compressWebContext:false,searchCache:false,responseCache:false},scope);
  // A screened, standalone textbook question needs no external classification.
  if(input.contribution?.standalone)fallback.plannerAllowed=false;
  const linkRequest=lastUserIndex===messages.length-1?requestedPageLinks(latestUserQuery):null;
  const linkUrl=linkRequest?.length===1?publicPageUrl(linkRequest[0]):null;
  if(linkRequest){
    if(!fallback.webAllowed)return localChatResponse("Web erişimi kapalı olduğu için bağlantıyı açmadım.",body.stream!==false);
    if(scope.comparison||scope.live)return localChatResponse("Bağlantı okumayı normal sohbet modunda kullanabilirsin.",body.stream!==false);
    if(!linkUrl)return localChatResponse("Bir defada bir herkese açık HTTPS bağlantısı gönder. İlk sürüm giriş gerektiren, özel ağ ve sorgu parametreli bağlantıları açmaz.",body.stream!==false);
  }
  if(standing&&fallback.webAllowed&&fallback.publicShort){
    fallback.plannerAllowed=false;
    fallback.expandResearch=true;
    fallback.avoidAutomaticWeb=false;
  }
  const advanced=process.env.NEXUS_ADVANCED_RESEARCH==="true";
  const need=advanced?researchNeed(latestUserQuery):"OPTIONAL";
  if(advanced&&!scope.attachments&&!scope.specialContext&&need!=="OPTIONAL"){
    fallback.plannerAllowed=false;
    if(need==="NONE"&&!fallback.forceWeb)fallback.avoidAutomaticWeb=true;
    if(need!=="NONE"&&fallback.publicShort&&fallback.webAllowed&&!scope.comparison&&!scope.live){
      fallback.expandResearch=true;fallback.avoidAutomaticWeb=false;
    }
  }
  const workLookup=preferences.workspaceArea==="work"&&!scope.attachments&&!scope.specialContext&&!scope.live&&!scope.comparison&&
    !refinement&&!linkRequest&&!input.privateProject&&fallback.webAllowed&&fallback.publicShort&&wantsCurrentWeb(latestUserQuery);
  // Explicit Work searches use the same streaming, privacy and quota checks as
  // other chat searches. Classify only the current message, never history.
  const workPlan=plainWork&&!input.privateProject&&!refinement&&!linkRequest?planWorkMessage(latestUserQuery):null;
  const workResearch=fallback.publicShort&&workPlan?.tool==="research"&&!workPlan.manual&&workPlan.steps?.length===1?workPlan:null;
  if(workResearch&&!fallback.webAllowed)return localChatResponse("Web erişimi kapalı olduğu için araştırma başlatmadım.",body.stream!==false);
  if(workResearch&&!workResearch.query)return localChatResponse(/\b(?:research|investigate|search)\b/i.test(latestUserQuery)
    ?"What topic should I research?":"Hangi konuyu araştırmamı istersin?",body.stream!==false);
  if(workLookup||workResearch){
    fallback.plannerAllowed=false;
    fallback.expandResearch=true;
    fallback.avoidAutomaticWeb=false;
    fallback.exactCache=false;
  }
  let intelligence=greeting?{...fallback,thinking:"fast" as const}:fallback;
  const configuredKey = process.env.OPENROUTER_API_KEY || process.env.AI_API_KEY;
  if (!configuredKey) return fail("Yapay zekâ sağlayıcısı sunucuda yapılandırılmamış.", 503);
  const key:string=configuredKey;
  // Independent catalog discovery and verified owner access can overlap on direct manual-model chats.
  // No entitlement is cached; no provider dispatch or financial reservation happens here.
  const prefetchManualCatalog=(!fallback.plannerAllowed||skipGreetingClassification)&&!scope.comparison&&model!=="auto"&&!req.signal.aborted;
  const earlyCatalog=prefetchManualCatalog?timed("catalog",()=>getFreeCatalog(process.env.AI_BASE_URL||"https://openrouter.ai/api/v1",key)).catch(()=>null):undefined;
  const ownerChat=await timed("ownerAccess",()=>hasOwnerChatAccess(user.id));
  let plannerMode:"model"|"fallback"|"skipped"|"cached"="skipped",plannerMs=0,plannerModel:string|undefined,plannerFailure:PlannerFailure|undefined;
  const semanticTools=semanticImageRouting&&!scope.specialContext&&!refinement&&!linkRequest&&latestUserQuery.length<=800;
  const definition=definitionIntent(latestUserQuery);
  const plannerCacheKey=definition&&fallback.exactCache&&!refinement&&!scope.attachments&&!scope.comparison&&!scope.live&&preferences.memoryMode==="off"&&!preferences.systemPrompt&&!preferences.gemId&&!preferences.gemInstruction&&!body.projectId&&!preferences.webSearch&&!preferences.skipResponseCache&&messages.filter(m=>m.role==="user").length===1&&lastUserIndex===messages.length-1?privatePlannerCache.key(user.id,JSON.stringify([definition,preferences.thinkingMode,preferences.webAccess,semanticTools?"semantic-tool-v1":"text-only"])):undefined;
  const cachedDecision=plannerCacheKey?parseModelDecision(privatePlannerCache.get(plannerCacheKey),semanticTools):null;
  // A narrow match follow-up has a deterministic user-context resolver.
  // Preserve privacy, explicit deep mode, scoped instructions and normal research quota.
  const directMatchDetail=fallback.webAllowed&&!greeting&&!refinement&&!scope.attachments&&!scope.comparison&&!scope.live&&
    !projectId&&!preferences.gemId&&!preferences.gemInstruction&&!preferences.systemPrompt&&preferences.thinkingMode!=="deep"&&
    lastUserIndex===messages.length-1&&Boolean(matchDetailFollowup(messages));
  if(cachedDecision){intelligence=applyModelDecision(fallback,cachedDecision,preferences,scope.attachments);plannerMode="cached";}
  if(!greeting&&!skipGreetingClassification&&!cachedDecision&&!directMatchDetail&&fallback.plannerAllowed&&!refinement&&!scope.attachments&&!req.signal.aborted){
    plannerMode="fallback";
    plannerFailure="routing";
    try{
      const route=await timed("plannerRouting",()=>routeModel({base:process.env.AI_BASE_URL||"https://openrouter.ai/api/v1",key,requested:"auto",defaultId:"",query:"Kısa sınıflandırma ve JSON",images:0,inputTokens:Buffer.byteLength(latestUserQuery)+Buffer.byteLength(semanticTools?semanticPlannerInstruction:plannerInstruction),maxCompletionTokens:384,web:false,freeOnly:true,purpose:"planner",onTiming:(stage,ms)=>addStage(stage,ms)}));
      plannerFailure="quota";
      if(!req.signal.aborted&&await timed("plannerQuota",()=>ownerChat?reserveOwnerChat(user.id,null,0):reserveRequest(user.id,"chat",0))){
        plannerModel=route.model.id;
        // A local task category gives the existing classifier context without disclosing earlier text.
        const priorUser=!scope.specialContext && !scope.live && !scope.comparison && lastUserIndex>0
          ? messages.slice(Math.max(0,lastUserIndex-8),lastUserIndex).findLast(turn=>turn.role==="user") : undefined;
        const previousTask=typeof priorUser?.content==="string"?routingTask(priorUser.content.slice(0,2000),0):undefined;
        const priorTask=previousTask==="code"||previousTask==="reasoning"?previousTask:undefined;
        const result=await requestModelDecision({query:latestUserQuery,priorTask,key,route,signal:req.signal,profile:fallback.thinking,semanticTools});
        plannerMs=result.latencyMs;
        plannerFailure=result.reason;
        if(!req.signal.aborted)await notePlannerOutcome(route.model.id,result);
        const cost=reportedCost(result.usage);
        if(cost!==undefined&&cost>0)await noteUnexpectedFreeCost(route.model.id);
        if(result.status===429)await noteFreeRateLimit(route.model.id,result.rateLimit?.wait,result.rateLimit?.scope);
        const plannerUsage=result.usage;
        if(plannerUsage)await timed("plannerLog",()=>writeUsageLog({user_id:user.id,model:route.model.id,provider:"OPENROUTER",feature:"planner",prompt_tokens:Number.isSafeInteger(plannerUsage.prompt_tokens)&&plannerUsage.prompt_tokens>=0?plannerUsage.prompt_tokens:estimateTokens(latestUserQuery+(semanticTools?semanticPlannerInstruction:plannerInstruction)),completion_tokens:Number.isSafeInteger(plannerUsage.completion_tokens)&&plannerUsage.completion_tokens>=0?plannerUsage.completion_tokens:384,cost_microusd:cost}));
        if(result.decision&&!req.signal.aborted){
          if(semanticTools&&result.decision.tool==="image"){
            recordImageDispatch("success","semantic_handoff");
            return imageHandoffResponse();
          }
          if(semanticTools&&result.decision.tool==="clarify"){
            recordImageDispatch("blocked","ambiguous_intent");
            return localChatResponse("Bir görsel oluşturmamı mı istiyorsun, yoksa metin olarak yanıtlamamı mı?",body.stream!==false);
          }
          intelligence=applyModelDecision(fallback,result.decision,preferences,scope.attachments);plannerMode="model";if(plannerCacheKey&&result.decision.cache&&result.decision.research==="none")privatePlannerCache.put(plannerCacheKey,JSON.stringify(result.decision));
        }
      }
    }catch(error){
      if(plannerFailure==="routing"&&error instanceof Error){
        if(error.message==="CORE_COOLDOWN")plannerFailure="routing_cooldown";
        else if(error.message==="CORE_MODEL")plannerFailure="routing_no_model";
        else if(error.message==="CORE_CATALOG"||error.name==="TimeoutError"||error.name==="AbortError")plannerFailure="routing_catalog";
      }
      /* Keep deterministic fallback when planner or reservation is unavailable. */
    }
  }
  if(req.signal.aborted)return fail("İstek iptal edildi.",499);
  if(semanticTools&&plannerMode==="fallback"&&possibleIncompleteImageRequest(latestUserQuery)){
    recordImageDispatch("blocked","intent_unavailable");
    return localChatResponse("Görsel isteğini kesin olarak anlayamadım. Bir resim oluşturmamı mı istiyorsun? İstersen isteğini /çiz ile başlayarak gönderebilirsin.",body.stream!==false);
  }
  if(directMatchDetail&&!cachedDecision)intelligence={...fallback,thinking:"fast",avoidAutomaticWeb:false};
  const canResearch=!greeting&&!refinement&&intelligence.webAllowed&&(intelligence.forceWeb||(!attachments.length&&body.comparison!==true&&preferences.liveVoice!==true&&(!intelligence.enabled||(intelligence.publicShort&&!intelligence.avoidAutomaticWeb))));
  const research=!linkRequest&&canResearch?integratedResearchRequest(messages.slice(0,lastUserIndex+1),intelligence.forceWeb||intelligence.expandResearch):null;
  if(research&&preferences.workspaceArea==="work"){
    research.work=true;
    // Keep the full request for privacy checks and the final response. Only
    // shorten an already approved query, and check the subject independently.
    if(research.query&&workResearch?.query&&!research.standing){
      const subject=integratedResearchRequest([{role:"user",content:workResearch.query}],true);
      research.query=subject?.query??"";
    }
    if(workLookup)research.fresh=true;
    if(!advanced&&(input.privateProject||referencesPrivateProject(research.query,body.memory)))research.query="";
    if(!advanced)research.mode=preferences.thinkingMode==="deep"?"DEEP":"STANDARD";
  }
  if(advanced&&research){
    const publicHosting=hostingQuery(latestUserQuery,body.memory,preferences.projectResearch===true&&preferences.memoryMode!=="off"&&!preferences.cloudMemory&&!projectId);
    if(publicHosting&&research.query)research.query=publicHosting;
    else if(input.privateProject||referencesPrivateProject(research.query,body.memory))research.query="";
    research.mode=need==="DEEP_RESEARCH"||need==="HIGH_STAKES"||preferences.thinkingMode==="deep"?"DEEP":need==="REQUIRED"?"STANDARD":"QUICK";
    research.locale=/[ğüşöçıİ]|\b(?:nedir|ara|bul|hangi)\b/iu.test(latestUserQuery)?"tr":"en";
  }
  if(research&&workResearch?.deep)research.mode="DEEP";
  if(research&&intelligence.expandResearch&&!intelligence.forceWeb)research.manual=false;
  if (research && !research.query) return localChatResponse("Webde aramak için kişisel veya gizli bilgi içermeyen kısa ve açık bir konu yaz. Kişisel sohbet bilgileri arama sağlayıcısına gönderilmez.", body.stream !== false);

  return {
    messages, lastUserIndex, checkIn, greeting, continuation, refinement, routingHint,
    scope, linkRequest, linkUrl, intelligence, key, earlyCatalog, ownerChat,
    studyMode:workPlan?.tool==="study"&&!workPlan.manual?workPlan.studyMode:undefined,
    definition, research, plannerMode, plannerMs, plannerModel, plannerFailure,
  };
}

export type ChatPlan = Exclude<Awaited<ReturnType<typeof planChat>>, Response>;
