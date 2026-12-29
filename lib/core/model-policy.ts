import {modelPriorityForTask,routingTask} from "./plans.ts";
export type CatalogModel = {id:string; context:number; vision:boolean; nativeVideo?:boolean; prompt:number; completion:number; request:number; image:number; supported:string[]; cachedInputCeiling?:number; created?:number; description?:string; maxCompletionTokens?:number};
/** Maximum reserved model cost per chat request (input + output + margin).
 * Existing smaller daily, wallet and account limits still apply. */
export const MAX_CHAT_REQUEST_MICROUSD=400_000;
export function capChatRequestBudget(budget:unknown,accountBudgetApproved=false){
 if(typeof budget!=="number"||!Number.isSafeInteger(budget)||budget<0)return 0;
 // The account's previously authorized finite budget is always the outer ceiling.
 return accountBudgetApproved?budget:Math.min(budget,MAX_CHAT_REQUEST_MICROUSD);
}
export function isFreeModel(m: CatalogModel) {
  return m.prompt === 0 && m.completion === 0 && m.request === 0 && m.image === 0 &&
    (m.cachedInputCeiling === undefined || m.cachedInputCeiling === 0);
}

/** Shared input eligibility for routing and error classification. */
export function matchesRoutingInput(m:CatalogModel,images:number,inputTokens:number,purpose:"answer"|"planner"="answer",nativeVideo=false){
 return Number.isSafeInteger(inputTokens)&&inputTokens>=0&&Number.isSafeInteger(images)&&images>=0&&Number.isSafeInteger(m.context)&&m.context>=inputTokens+(purpose==="planner"?640:4096)&&(!images||m.vision)&&(!nativeVideo||m.nativeVideo===true);
}
export function hasBlockedEligibleFreeModel(models:readonly CatalogModel[],args:{images:number;inputTokens:number;purpose?:"answer"|"planner";nativeVideo?:boolean;exclude?:string},blocked:(id:string)=>boolean){
 return models.some(m=>m.id!==args.exclude&&isFreeModel(m)&&matchesRoutingInput(m,args.images,args.inputTokens,args.purpose,args.nativeVideo)&&blocked(m.id));
}
export function chooseModel(models:CatalogModel[],requested:string,defaultId:string,query:string,images:number,inputTokens:number,healthScore:(id:string)=>number=()=>0,purpose:"answer"|"planner"="answer",desiredOutput?:number) {
  const accepts=(m:CatalogModel)=>matchesRoutingInput(m,images,inputTokens,purpose);
  if(requested!=="auto"){
    const exact=models.find(m=>m.id===(requested||defaultId)&&accepts(m)&&(requested||isFreeModel(m)));
    if(exact) return exact;
    if(requested) return undefined;
  }
  if(!models.length)return undefined;
  const task=routingTask(query,images,inputTokens);
  const preferred=modelPriorityForTask(task);
  const defaultModelId=defaultId?.trim();
  const code=task==="code",reason=task==="reasoning";
  const complex=reason||code||task==="long"||query.length>800||inputTokens>12000;
  const long=inputTokens>12000||query.length>1200;
  // Capture one clock and one health observation per candidate for a stable sort.
  const now=Date.now()/1000;
  const score=(m:CatalogModel)=>{
    const meta=(m.id+" "+(m.description||"")).toLowerCase();
    const rank=preferred.indexOf(m.id);
    const priority=rank<0?0:Math.max(0,1.5-rank*.25);
    const observed=healthScore(m.id);
    const performance=(Number.isFinite(observed)?Math.min(0,Math.max(-5,observed)):0)*(purpose==="planner"?2:task==="chat"?1.5:1);
    const created=m.created;
    const recency=typeof created==="number"&&Number.isFinite(created)&&created>0&&created<=now?Math.max(0,1-(now-created)/(180*86400)):0;
    const formatBonus=purpose==="planner"? (m.supported.includes("response_format")?4:0)+(m.supported.includes("temperature")?0.5:0):0;
    return priority+performance-outputShortfall(m,inputTokens,desiredOutput)+recency+formatBonus+(code&&/coder|coding|code|programming/.test(meta)?5:0)
      +(complex&&/reason|think|math|analysis/.test(meta)?4:0)
      +(!complex&&/mini|flash|lite|small|fast|haiku/.test(meta)?3:0)
      +(long?Math.min(m.context/Math.max(inputTokens*4,1),4):0)
      +(m.id===defaultModelId?0.15:0)+Math.min(m.context,128000)/128000;
  };
  // Only the winning model is needed; score each eligible free candidate once.
  let winner:CatalogModel|undefined,best=-Infinity;
  for(const model of models){
    if(!isFreeModel(model)||!accepts(model))continue;
    const value=score(model);
    if(!winner||value>best||(value===best&&model.id.localeCompare(winner.id)<0)){winner=model;best=value;}
  }
  return winner;
}
export function estimateReservation(m:CatalogModel,inputTokens:number,images:number,web:boolean,outputTokens=4096){
  const total=(m.cachedInputCeiling ?? m.prompt)*inputTokens+m.completion*outputTokens+m.request+m.image*images+(web?0.05:0);
  return Math.ceil(total*1.25*1e6);
}

export function modelOutputLimit(m:CatalogModel,inputTokens:number,desired:number){
 if(![m.context,inputTokens,desired].every(n=>Number.isSafeInteger(n)&&n>=0))return 0;
 const available=Math.max(0,m.context-inputTokens);
 const modelMax=Number.isSafeInteger(m.maxCompletionTokens)&&m.maxCompletionTokens!>0?m.maxCompletionTokens!:4096;
 return Math.max(0,Math.min(Math.floor(desired),available,modelMax));
}
/** Long-form requests may use the advertised model capacity rather than a fixed profile cap.
 * Never infer an unknown output maximum, and never bypass the existing paid budget. */
export function answerOutputLimit(m:CatalogModel,inputTokens:number,profileLimit:number,budget:number|undefined,images=0,preferCapacity=false,accountBudgetApproved=false){
 const advertised=Number.isSafeInteger(m.maxCompletionTokens)&&m.maxCompletionTokens!>0?m.maxCompletionTokens!:undefined;
 const free=isFreeModel(m);
 // Paid routing must never invent a budget when an entitlement lookup failed.
 const boundedBudget=free&&budget===undefined?undefined:capChatRequestBudget(budget,accountBudgetApproved);
 const permitted=preferCapacity&&(free||(boundedBudget!==undefined&&boundedBudget>0));
 const desired=permitted&&advertised!==undefined?Math.max(profileLimit,advertised):profileLimit;
 const providerLimit=modelOutputLimit(m,inputTokens,desired);
 const maxCompletionTokens=boundedBudget===undefined?providerLimit:affordableOutput(m,inputTokens,providerLimit,boundedBudget,images);
 const limitReason=maxCompletionTokens<providerLimit?"budget":providerLimit<desired||permitted&&advertised!==undefined?"model":"profile";
 return {maxCompletionTokens,limitReason} as const;
}
export function affordableOutput(m: CatalogModel, inputTokens: number, desired: number, budget: number, images=0) {
  const prices=[m.prompt,m.cachedInputCeiling??m.prompt,m.completion,m.request,m.image];
  if(![inputTokens,desired,budget,images].every(n=>Number.isSafeInteger(n)&&n>=0)||prices.some(n=>!Number.isFinite(n)||n<0))return 0;
  const fixed=(m.cachedInputCeiling??m.prompt)*inputTokens+m.request+m.image*images;
  const fits=(tokens:number)=>estimateReservation(m,inputTokens,images,false,tokens)<=budget;
  if(!Number.isFinite(fixed)||!fits(0))return 0;
  if(m.completion===0)return desired;
  // Use the same rounded reservation function as the billing path. Binary search avoids
  // floating-point boundary errors and accounts for all fixed costs.
  let low=0,high=desired;
  while(low<high){
   const middle=low+Math.ceil((high-low)/2);
   if(fits(middle))low=middle;else high=middle-1;
  }
  return low;
}
export function parsePrice(v:unknown):number|null{
  if((typeof v!=="number"&&typeof v!=="string")||String(v).trim()==="")return null;
  const n=Number(v);return Number.isFinite(n)&&n>=0?n:null;
}

/** Narrow cap for the observed Luna chat model, only on isolated social prompts.
 * Other models and reasoning-capable/unknown catalog entries retain normal limits. */
export function isolatedSocialOutputLimit(model:CatalogModel,profileLimit:number,isolated:boolean){
 if(!isolated||model.id!=="openai/gpt-5.6-luna"||!Number.isSafeInteger(profileLimit)||profileLimit<=0||
    !model.supported.some(p=>p==="max_tokens"||p==="max_completion_tokens")||
    model.supported.some(p=>typeof p==="string"&&/reason|think/i.test(p)))return profileLimit;
 return Math.min(256,profileLimit);
}

export function outputShortfall(m:CatalogModel,input:number,desired:number|undefined){
 if(!desired||!Number.isSafeInteger(desired)||desired<1)return 0;
 return 4*(1-modelOutputLimit(m,input,desired)/desired);
}
