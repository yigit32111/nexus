import {mkdir,writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {readCatalogResponse} from "../lib/core/catalog-response.ts";
import {premiumCatalog} from "../lib/billing/premium.ts";
import {chooseModel,estimateReservation,modelOutputLimit} from "../lib/core/model-policy.ts";

export const lunaModel="openai/gpt-5.6-luna";
const endpoint="https://openrouter.ai/api/v1/models";
const sample=Object.freeze({requests:6,inputTokensPerRequest:2048,outputTokensPerRequest:512});
const baseReport={mode:"public_catalog_only",model:lunaModel,inferenceRequests:0,actualInferenceCostMicrousd:0,realModelResponseVerified:false,sample};
const fail=reason=>({...baseReport,passed:false,reason});

/** Estimate a fictional six-request text-only run; no paid requests or credentials. */
export function lunaPreflight(payload){
 if(!Array.isArray(payload?.data))return fail("invalid_catalog");
 const entries=payload.data.filter(x=>x?.id===lunaModel);
 if(entries.length!==1)return fail(entries.length?"duplicate_model":"model_not_listed");
 const [model]=premiumCatalog(entries,[lunaModel]);
 if(!model)return fail("unsupported_or_unverified_pricing");
 if(chooseModel([model],"auto","auto","Test",0,sample.inputTokensPerRequest)!==undefined)return fail("auto_paid_isolation");
 if(chooseModel([model],lunaModel,"","Test",0,sample.inputTokensPerRequest)?.id!==lunaModel)return fail("manual_selection_unavailable");
 if(modelOutputLimit(model,sample.inputTokensPerRequest,sample.outputTokensPerRequest)!==sample.outputTokensPerRequest)return fail("sample_context_or_output_limit");
 const estimatedReservationMicrousd=sample.requests*estimateReservation(model,sample.inputTokensPerRequest,0,false,sample.outputTokensPerRequest);
 if(!Number.isSafeInteger(estimatedReservationMicrousd)||estimatedReservationMicrousd<=0)return fail("invalid_estimate");
 return {...baseReport,passed:true,manualModelEligible:true,autoExcludesPaid:true,promptUsdPerMillion:model.prompt*1e6,completionUsdPerMillion:model.completion*1e6,estimatedReservationMicrousd,estimateIncludesMargin:true,contextTokens:model.context};
}
export async function fetchLunaPreflight(fetcher=fetch){
 try{
  const response=await fetcher(endpoint,{method:"GET",headers:{Accept:"application/json"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000)});
  return lunaPreflight(await readCatalogResponse(response));
 }catch{return fail("catalog_unavailable");}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=await fetchLunaPreflight();
 await mkdir("test-results",{recursive:true});
 await writeFile("test-results/full-system-luna-preflight.json",JSON.stringify(report,null,2)+"\n");
 console.log(JSON.stringify(report,null,2));
 if(!report.passed)process.exitCode=1;
}
