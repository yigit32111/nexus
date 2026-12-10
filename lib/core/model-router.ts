import {waitForAdvisoryRefresh} from "./advisory-refresh";
import "server-only";
import {modelHealth} from "./model-health";
import {PlannerHealth} from "./planner-health";
const plannerHealth=new PlannerHealth();
export function notePlannerOutcome(id:string,outcome:{decision:unknown;reason?:string;latencyMs:number}){plannerHealth.observe(id,outcome);}
import {readCatalogResponse} from "./catalog-response";
import {combinedHealthPenalty} from "./health-weight";
import {refreshPersistentHealth,persistentHealthScore} from "./persistent-model-health";
export {modelHealth} from "./model-health";
import {answerOutputLimit,isolatedSocialOutputLimit,isFreeModel,chooseModel,estimateReservation,capChatRequestBudget,MAX_CHAT_REQUEST_MICROUSD,hasBlockedEligibleFreeModel} from "./model-policy";
import {OPENROUTER_BASE,FREE_DISCOVERY_URL,discoverFreeCatalog,validProviderBase,includeUnlabelledZeroPriceModels,type FreeCatalogModel} from "./free-catalog";
import {premiumCatalog} from "../billing/premium";
import {FEATURED_PRO_MODELS} from "./plans";
// Known incident at rollout. A fresh process allows organic retries after 15 minutes.
const unavailableUntil=new Map<string,number>([["google/gemma-4-26b-a4b-it:free",Date.now()+900000]]);
let freePoolUntil=0;
const unexpectedCostUntil=new Map<string,number>();
export function noteUnexpectedFreeCost(id:string){
 const now=Date.now();
 for(const [k,v] of unexpectedCostUntil)if(v<=now)unexpectedCostUntil.delete(k);
 unexpectedCostUntil.set(id,now+3600000);
}
function costSafe(id:string){return (unexpectedCostUntil.get(id)||0)<=Date.now();}
export function noteFreeRateLimit(id:string,seconds?:string,scope:"account"|"model"|"unknown"="unknown"){
 const now=Date.now();
 const delay=Math.min(3600000,Math.max(30000,Number(seconds||60)*1000||60000));
 for(const [k,v] of unavailableUntil)if(v<=now)unavailableUntil.delete(k);
 if(scope==="model"){
  unavailableUntil.set(id,Math.max(unavailableUntil.get(id)??0,now+delay));
  modelHealth.observe(id,false,0,now);
 }else freePoolUntil=Math.max(freePoolUntil,now+delay);
}
function availableFree(id:string){return (unavailableUntil.get(id)||0)<=Date.now()&&freePoolUntil<=Date.now();}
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
   catalog={models:free,paid,expires:Date.now()+120000};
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
export async function routeModel(args:{base:string;key:string;requested:string;defaultId:string;query:string;images:number;nativeVideo?:boolean;inputTokens:number;maxCompletionTokens:number;budget?:number;web:boolean;freeOnly?:boolean;exclude?:string;purpose?:"answer"|"planner";preferModelCapacity?:boolean;accountBudgetApproved?:boolean;isolatedSocial?:boolean;onTiming?:(stage:"catalog"|"health",ms:number)=>void}){
 if(args.web||args.nativeVideo&&args.freeOnly!==true)throw new Error("CORE_PAID_DISABLED");
 if(args.requested==="auto"&&freePoolUntil>Date.now())throw new Error("CORE_COOLDOWN");
 async function timed<T>(stage:"catalog"|"health",work:()=>Promise<T>){const started=Date.now();try{return await work();}finally{args.onTiming?.(stage,Date.now()-started);}}
 const [free]=await Promise.all([timed("catalog",()=>getFreeCatalog(args.base,args.key)).catch(()=>{throw new Error("CORE_CATALOG");}),args.requested==="auto"?timed("health",()=>waitForAdvisoryRefresh(refreshPersistentHealth,250)):Promise.resolve()]);
 const catalog=args.freeOnly===false && args.requested!=="auto" ? [...free,...await getPremiumCatalog(args.base,args.key)] : free;
 const candidates=catalog.filter(m=>(!args.nativeVideo||m.nativeVideo===true&&m.prompt===0&&m.completion===0&&m.request===0&&m.image===0)&&m.id!==args.exclude&&(args.freeOnly===false||costSafe(m.id))&&(args.requested!=="auto"||(availableFree(m.id)&&modelHealth.available(m.id))));
 const eligible=args.purpose==="planner"?candidates.filter(m=>plannerHealth.available(m.id)):candidates;
 const model=chooseModel(eligible,args.requested,args.defaultId,args.query,args.images,args.inputTokens,id=>args.purpose==="planner"?plannerHealth.score(id):combinedHealthPenalty(modelHealth.score(id),persistentHealthScore(id)),args.purpose);
 if(!model)throw new Error(args.requested==="auto"&&hasBlockedEligibleFreeModel(free,args,id=>!availableFree(id)||!modelHealth.available(id)||!costSafe(id)||args.purpose==="planner"&&!plannerHealth.available(id))?"CORE_COOLDOWN":"CORE_MODEL");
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
 return {model,maxCompletionTokens,limitReason,reserve,maxPrice};
}

