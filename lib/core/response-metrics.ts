import {sanitizeKnowledgeMetrics,type KnowledgeMetrics} from "./knowledge-metrics.ts";
/** Provider usage is distinct from estimates and from the external search bill. */
export const STAGE_KEYS=["auth","rateGate","requestBody","ownerAccess","attachments","plannerRouting","plannerQuota","plannerLog","context","memoryRead","memoryRank","catalog","health","billingAccess","research","evidence","routing","completionReserve","providerHeaders","providerFirstContent","providerBody","billingSettlement","healthWrite","usageLog"] as const;
export type StageKey=typeof STAGE_KEYS[number];
export type StageMs=Partial<Record<StageKey,number>>;
export const STAGE_LABELS:Record<StageKey,string>={
 auth:"Kimlik doğrulama",rateGate:"İstek hız sınırı kontrolü",requestBody:"İstek gövdesi",ownerAccess:"Sahip erişim kontrolü",attachments:"Ek dosya hazırlama",
 plannerRouting:"Planlayıcı model seçimi",plannerQuota:"Planlayıcı kota kontrolü",plannerLog:"Planlayıcı kullanım kaydı",
 context:"Bağlam hazırlama",memoryRead:"Bulut hafızası",memoryRank:"Hafıza sıralaması",catalog:"Model kataloğu",health:"Model sağlık ölçümleri",billingAccess:"Üyelik ve bütçe kontrolü",
 research:"Web araştırması (kota dahil)",evidence:"Kaynak hazırlama",routing:"Yanıt modeli yönlendirme",completionReserve:"Yanıt bütçe rezervasyonu",
 providerHeaders:"Sağlayıcı başlıkları",providerFirstContent:"Sağlayıcı ilk görünür metin",providerBody:"Sağlayıcı akışı / gövdesi",
 billingSettlement:"Maliyet mutabakatı",healthWrite:"Model sağlık kaydı",usageLog:"Yanıt kullanım kaydı",
};
export function stageTimingRows(value:unknown){
 const stages=sanitizeStageMs(value);
 return stages?STAGE_KEYS.flatMap(key=>stages[key]===undefined?[]:[{key,label:STAGE_LABELS[key],ms:stages[key]}]):[];
}

export type OutputDiagnostics={
 allocatedTokens:number;
 limitReason:"budget"|"model"|"profile";
 reservedMicrousd:number;
 deadlineMs:number;
 finishReason:"stop"|"length"|"content_filter"|"error"|"tool_calls"|"function_call"|"unknown";
};
export function sanitizeOutputDiagnostics(value:unknown):OutputDiagnostics|undefined{
 if(!value||typeof value!=="object"||Array.isArray(value))return undefined;
 const d=value as Partial<OutputDiagnostics>;
 const allocatedTokens=count(d.allocatedTokens),reservedMicrousd=count(d.reservedMicrousd),deadlineMs=count(d.deadlineMs);
 if(!allocatedTokens||reservedMicrousd===undefined||!deadlineMs||deadlineMs>600000||
   (d.limitReason!=="budget"&&d.limitReason!=="model"&&d.limitReason!=="profile"))return undefined;
 const finishReason=d.finishReason==="stop"||d.finishReason==="length"||d.finishReason==="content_filter"||d.finishReason==="error"||d.finishReason==="tool_calls"||d.finishReason==="function_call"?d.finishReason:"unknown";
 return {allocatedTokens,reservedMicrousd,deadlineMs,limitReason:d.limitReason,finishReason};
}
export type ResponseMetrics={
 stageMs?:StageMs;knowledge?:KnowledgeMetrics;outputDiagnostics?:OutputDiagnostics;
 promptTokens:number;completionTokens:number;estimated:boolean;
 cacheHit?:boolean;costMicrousd?:number;cachedTokens?:number;reasoningTokens?:number;
 latencyMs?:number;firstTokenMs?:number;webSourceCount?:number;
 searchMode?:"manual"|"auto";costAnomaly?:boolean;
 researchPasses?:number;sourceCacheHit?:boolean;compressedChars?:number;historySavedBytes?:number;thinkingMode?:"fast"|"balanced"|"deep";plannerMode?:"model"|"fallback"|"skipped"|"cached";plannerMs?:number;plannerModel?:string;plannerFailure?:string;
};
const count=(v:unknown):number|undefined=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=1_000_000_000?v:undefined;
export function sanitizeStageMs(value:unknown):StageMs|undefined{
 if(!value||typeof value!=="object"||Array.isArray(value))return undefined;
 const result:StageMs={};
 for(const key of STAGE_KEYS){const ms=count((value as Record<string,unknown>)[key]);if(ms!==undefined&&ms<=600000)result[key]=ms;}
 return Object.keys(result).length?result:undefined;
}
export function sanitizeMetrics(value:unknown):ResponseMetrics|undefined{
 if(!value||typeof value!=="object")return undefined;
 const v=value as Partial<ResponseMetrics>;
 const promptTokens=count(v.promptTokens),completionTokens=count(v.completionTokens);
 if(promptTokens===undefined||completionTokens===undefined)return undefined;
 const cached=count(v.cachedTokens),reasoning=count(v.reasoningTokens);
 const stageMs=sanitizeStageMs(v.stageMs);
 const knowledge=sanitizeKnowledgeMetrics(v.knowledge);
 const outputDiagnostics=sanitizeOutputDiagnostics(v.outputDiagnostics);
 return {...(knowledge?{knowledge}:{}),...(stageMs?{stageMs}:{}),...(outputDiagnostics?{outputDiagnostics}:{}),promptTokens,completionTokens,estimated:v.estimated!==false,...(v.cacheHit===true?{cacheHit:true}:{}),
  costMicrousd:count(v.costMicrousd),
  cachedTokens:cached!==undefined&&cached<=promptTokens?cached:undefined,
  reasoningTokens:reasoning!==undefined&&reasoning<=completionTokens?reasoning:undefined,
  latencyMs:count(v.latencyMs),firstTokenMs:count(v.firstTokenMs),
  webSourceCount:count(v.webSourceCount),...(count(v.plannerMs)!==undefined?{plannerMs:count(v.plannerMs)}:{}),...(["model","fallback","skipped","cached"].includes(v.plannerMode??"")?{plannerMode:v.plannerMode}:{}),...(typeof v.plannerModel==="string"&&/^[a-z0-9._-]+\/[a-z0-9._:-]+$/i.test(v.plannerModel)&&v.plannerModel.length<=180?{plannerModel:v.plannerModel}:{}),...(["ineligible","timeout","aborted","network","rate_limit","provider_error","invalid_response","model_mismatch","unexpected_cost","unknown_cost","incomplete","invalid_decision","quota","routing","routing_catalog","routing_cooldown","routing_no_model"].includes(v.plannerFailure??"")?{plannerFailure:v.plannerFailure}:{}),...(v.searchMode==="manual"||v.searchMode==="auto"?{searchMode:v.searchMode}:{}),...(v.costAnomaly===true?{costAnomaly:true}:{}),...(count(v.researchPasses)!==undefined?{researchPasses:count(v.researchPasses)}:{}),...(v.sourceCacheHit===true?{sourceCacheHit:true}:{}),...(count(v.compressedChars)!==undefined?{compressedChars:count(v.compressedChars)}:{}),...(count(v.historySavedBytes)!==undefined?{historySavedBytes:count(v.historySavedBytes)}:{}),...(["fast","balanced","deep"].includes(v.thinkingMode??"")?{thinkingMode:v.thinkingMode}:{})};
}
export function responseMetrics(usage:unknown,estPrompt:number,estCompletion:number,details:{stageMs?:StageMs;knowledge?:KnowledgeMetrics;outputDiagnostics?:unknown;costMicrousd?:number;latencyMs:number;firstTokenMs?:number;webSourceCount:number;searchMode?:"manual"|"auto";costAnomaly?:boolean;researchPasses?:number;sourceCacheHit?:boolean;compressedChars?:number;historySavedBytes?:number;thinkingMode?:"fast"|"balanced"|"deep";plannerMode?:"model"|"fallback"|"skipped"|"cached";plannerMs?:number;plannerModel?:string;plannerFailure?:string}):ResponseMetrics{
 const u=(usage&&typeof usage==="object"?usage:{}) as {prompt_tokens?:unknown;completion_tokens?:unknown;prompt_tokens_details?:{cached_tokens?:unknown};completion_tokens_details?:{reasoning_tokens?:unknown}};
 const p=count(u.prompt_tokens),c=count(u.completion_tokens);
 return sanitizeMetrics({promptTokens:p??estPrompt,completionTokens:c??estCompletion,estimated:p===undefined||c===undefined,
  cachedTokens:u.prompt_tokens_details?.cached_tokens,reasoningTokens:u.completion_tokens_details?.reasoning_tokens,...details})??{promptTokens:0,completionTokens:0,estimated:true};
}

export function unexpectedFreeCost(paid:boolean,costMicrousd:unknown){return !paid&&typeof costMicrousd==="number"&&Number.isFinite(costMicrousd)&&costMicrousd>0;}

/** Approximate throughput after first visible content; provider completion tokens can include reasoning.
 * Non-streamed, cached, estimated or sub-100ms windows are deliberately not scored. */
export function streamedTokenRate(metrics:ResponseMetrics):number|undefined{
 const start=metrics.stageMs?.providerFirstContent,end=metrics.stageMs?.providerBody;
 if(metrics.estimated||metrics.cacheHit||!metrics.completionTokens||start===undefined||end===undefined||end-start<100)return undefined;
 const rate=metrics.completionTokens*1000/(end-start);
 return Number.isFinite(rate)?Math.round(rate*10)/10:undefined;
}
