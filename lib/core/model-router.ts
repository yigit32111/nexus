import {waitForAdvisoryRefresh} from "./advisory-refresh";
import {prepareRoutingCatalog} from "./routing-preparation";
import "server-only";
import {selectRoute} from "./auto-selection";
import {routerMode,routingState,catalogRates} from "./routing-window";
import {modelHealth} from "./model-health";
import {PlannerHealth} from "./planner-health";
const plannerHealth=new PlannerHealth();
import {autoHealth} from "./auto-health-store";
export function notePlannerOutcome(id:string,outcome:{decision:unknown;reason?:string;latencyMs:number}){
 const delay=plannerHealth.observe(id,outcome);
 if(delay)return autoHealth.hold("planner:"+id,delay,"failure");
}
import {readCatalogResponse} from "./catalog-response";
import {combinedHealthPenalty} from "./health-weight";
import {refreshPersistentHealth,persistentHealthScore} from "./persistent-model-health";
export {modelHealth} from "./model-health";
import {answerOutputLimit,isolatedSocialOutputLimit,isFreeModel,matchesRoutingInput,estimateReservation,capChatRequestBudget,MAX_CHAT_REQUEST_MICROUSD,hasBlockedEligibleFreeModel} from "./model-policy";
import {OPENROUTER_BASE,FREE_DISCOVERY_URL,discoverFreeCatalog,validProviderBase,includeUnlabelledZeroPriceModels,type FreeCatalogModel} from "./free-catalog";
import {premiumCatalog} from "../billing/premium";
import {FEATURED_PRO_MODELS} from "./plans";
export function noteUnexpectedFreeCost(id:string){
 return autoHealth.hold("cost:"+id,3600000);
}
function costSafe(id:string){return !autoHealth.blocked("cost:"+id);}
export function noteFreeRateLimit(id:string,seconds?:string,scope:"account"|"model"|"unknown"="unknown"){
 const delay=Math.min(3600000,Math.max(30000,Number(seconds||60)*1000||60000));
 if(scope==="model"){
  const backoff=modelHealth.observe(id,false,0);
  return autoHealth.hold("model:"+id,Math.max(delay,backoff??0),"failure");
 }
 return autoHealth.hold("account",delay);
}
function availableFree(id:string){return !autoHealth.blocked("account")&&!autoHealth.blocked("model:"+id);}
function availablePlanner(id:string){return plannerHealth.available(id)&&!autoHealth.blocked("planner:"+id);}
const newest=(a:FreeCatalogModel,b:FreeCatalogModel)=>(b.created||0)-(a.created||0)||a.id.localeCompare(b.id);
const featured=new Set<string>(FEATURED_PRO_MODELS.map(m=>m.id));
let catalog:{expires:number;models:FreeCatalogModel[];paid:FreeCatalogModel[]}|undefined;
let loading:Promise<void>|undefined;
export async function getFreeCatalog(base:string,key:string){
 if(!validProviderBase(base))throw new Error("CORE_PROVIDER");
 if(!catalog||catalog.expires<Date.now()){
  if(!loading)loading=(async()=>{
   // Metadata only: one bounded supplemental zero-price discovery per shared refresh.
   // A failed optional lookup cannot disable the verified primary catalog.
   const read=(url:string,timeout:number)=>{
    const signal=AbortSignal.timeout(timeout);
    return fetch(url,{headers:{Authorization:`Bearer ${key}`},cache:"no-store",redirect:"error",signal}).then(r=>readCatalogResponse(r,8*1024*1024,signal));
   };
   const [payload,zeroPrice]=await Promise.all([
    read(OPENROUTER_BASE+"/models",12000),
    read(FREE_DISCOVERY_URL,4000).catch(()=>null),
   ]);
   const allow=process.env.NEXUS_PRO_MODELS?.split(",").map(s=>s.trim()).filter(Boolean);
   const free=discoverFreeCatalog(payload,zeroPrice,Date.now(),includeUnlabelledZeroPriceModels(process.env)).sort(newest).slice(0,100);
   const paid=Array.from(new Map(premiumCatalog(payload.data,allow?.length ? allow : undefined,true).map(m=>[m.id,m])).values()).sort((a,b)=>Number(featured.has(b.id))-Number(featured.has(a.id))||newest(a,b)).slice(0,100);
   const observedAt=Date.now();
   catalog={models:free,paid,expires:observedAt+120000};
   if(routerMode()!=="disabled")routingState.prices=catalogRates([...free,...paid],observedAt);
  })().finally(()=>{loading=undefined});
  await loading;
 }
 if(!catalog)throw new Error("CORE_CATALOG");
 return catalog.models;
}
export async function getPremiumCatalog(base:string,key:string){
 await getFreeCatalog(base,key);
 return catalog?.paid ?? [];
}
export async function routeModel(args:{base:string;key:string;requested:string;stream?:boolean;defaultId:string;query:string;images:number;nativeVideo?:boolean;inputTokens:number;maxCompletionTokens:number;budget?:number;web:boolean;freeOnly?:boolean;exclude?:string;purpose?:"answer"|"planner";preferModelCapacity?:boolean;accountBudgetApproved?:boolean;isolatedSocial?:boolean;onTiming?:(stage:"catalog"|"health",ms:number)=>void}){
 if(args.web||args.nativeVideo&&args.freeOnly!==true)throw new Error("CORE_PAID_DISABLED");
 async function timed<T>(stage:"catalog"|"health",work:()=>Promise<T>){const started=Date.now();try{return await work();}finally{args.onTiming?.(stage,Date.now()-started);}}
 const free=await prepareRoutingCatalog({
  automatic:args.requested==="auto",
  blocked:()=>autoHealth.blocked("account"),
  refreshCooldowns:()=>autoHealth.refresh(),
  loadCatalog:()=>timed("catalog",()=>getFreeCatalog(args.base,args.key)).catch(()=>{throw new Error("CORE_CATALOG");}),
  refreshAdvisory:()=>timed("health",()=>waitForAdvisoryRefresh(refreshPersistentHealth,80)),
 });
 const catalog=args.freeOnly===false && args.requested!=="auto" ? [...free,...await getPremiumCatalog(args.base,args.key)] : free;
 const candidates=catalog.filter(m=>(!args.nativeVideo||m.nativeVideo===true&&m.prompt===0&&m.completion===0&&m.request===0&&m.image===0)&&m.id!==args.exclude&&((args.freeOnly===false&&args.requested!=="auto")||costSafe(m.id))&&(args.requested!=="auto"||(availableFree(m.id)&&modelHealth.available(m.id))));
 const eligible=args.purpose==="planner"?candidates.filter(m=>availablePlanner(m.id)):candidates;
 const {model,decision}=selectRoute(eligible,args,id=>args.purpose==="planner"?plannerHealth.score(id):combinedHealthPenalty(modelHealth.score(id),persistentHealthScore(id)),routingState.health,routerMode());
 if(!model)throw new Error(args.requested==="auto"&&hasBlockedEligibleFreeModel(free,args,id=>!availableFree(id)||!modelHealth.available(id)||!costSafe(id)||args.purpose==="planner"&&!availablePlanner(id))?"CORE_COOLDOWN":"CORE_MODEL");
 const socialLimit=isolatedSocialOutputLimit(model,args.maxCompletionTokens,args.isolatedSocial===true&&args.purpose!=="planner");
 const {maxCompletionTokens,limitReason}=answerOutputLimit(model,args.inputTokens,socialLimit,args.budget,args.images,socialLimit===args.maxCompletionTokens&&args.purpose!=="planner"&&args.preferModelCapacity===true,args.accountBudgetApproved===true);
 const reserve=estimateReservation(model,args.inputTokens,args.images,false,maxCompletionTokens);
 const cap=args.budget===undefined?MAX_CHAT_REQUEST_MICROUSD:capChatRequestBudget(args.budget,args.accountBudgetApproved===true);
 if(!maxCompletionTokens||!Number.isSafeInteger(reserve)||reserve<0||reserve>cap)throw new Error("CORE_BUDGET");
 const maxPrice={prompt:model.prompt*1e6,completion:model.completion*1e6,request:0,image:0};
 // Every caller, including the planner, receives only a verified zero-cost Auto route.
 if((args.requested==="auto"||args.freeOnly!==false) &&
    (reserve!==0||!isFreeModel(model))){
  throw new Error("CORE_MODEL");
 }
 const hasFallback=args.requested==="auto"&&eligible.some(m=>m.id!==model.id&&isFreeModel(m)&&matchesRoutingInput(m,args.images,args.inputTokens,args.purpose,args.nativeVideo));
 return {model,maxCompletionTokens,limitReason,reserve,maxPrice,hasFallback,...(decision?{decision}:{})};
}

