import {mkdir,writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {readCatalogResponse} from "../lib/core/catalog-response.ts";
import {lunaModel,lunaPreflight} from "./full-system-luna-preflight.mjs";
const BASE="https://openrouter.ai/api/v1";
const base={mode:"account_metadata_only",model:lunaModel,inferenceRequests:0,actualInferenceCostMicrousd:0,realModelResponseVerified:false,realInferenceLatencyVerified:false};
const fail=(reason,extra={})=>({...base,...extra,passed:false,reason});
const keyPattern=/^sk-or-v1-[A-Za-z0-9_-]{24,200}$/;
const finite=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0;
async function readKey(response){
 if(!response.ok||!response.body){await response.body?.cancel().catch(()=>{});return null}
 const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
 let bytes=0,raw="";
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   bytes+=value.byteLength;
   if(bytes>32768)return null;
   raw+=decoder.decode(value,{stream:true});
  }
  raw+=decoder.decode();
  const d=JSON.parse(raw)?.data;
  return d&&typeof d==="object"&&!Array.isArray(d)?d:null;
 }catch{return null}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
}
/** Only two fixed read-only metadata requests; no chat/completions endpoint, no prompts. */
export async function lunaAccountPreflight(key,fetcher=fetch){
 if(typeof key!=="string"||!keyPattern.test(key))return fail("missing_or_invalid_key");
 const get=path=>fetcher(BASE+path,{method:"GET",headers:{Accept:"application/json",Authorization:"Bearer "+key},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000)});
 let metadata;
 try{metadata=await readKey(await get("/key"))}catch{return fail("key_metadata_unavailable")}
 if(!metadata)return fail("key_metadata_unavailable");
 if(metadata.is_management_key!==false||metadata.is_provisioning_key!==false)return fail("key_type_unverified");
 const budgetKnown=finite(metadata.limit_remaining);
 const zeroRemaining=budgetKnown&&metadata.limit_remaining===0;
 const account={keyAuthenticated:true,keyBudgetKnown:budgetKnown,zeroRemaining};
 let catalog;
 try{catalog=await readCatalogResponse(await get("/models/user"))}catch{return fail("account_catalog_unavailable",account)}
 const report=lunaPreflight(catalog);
 const modelListed=catalog.data.some(row=>row?.id===lunaModel);
 if(!report.passed)return fail(report.reason,{...account,modelListed});
 const remainingAllowsSample=budgetKnown?Math.floor(metadata.limit_remaining*1e6)>=report.estimatedReservationMicrousd:null;
 return {...base,...account,passed:true,modelListed,manualModelEligible:report.manualModelEligible,estimatedReservationMicrousd:report.estimatedReservationMicrousd,keyRemainingAllowsSample:remainingAllowsSample};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=await lunaAccountPreflight(process.env.NEXUS_TEST_STAGE_OPENROUTER_KEY);
 await mkdir("test-results",{recursive:true});
 await writeFile("test-results/full-system-luna-account.json",JSON.stringify(report,null,2)+"\n");
 console.log(JSON.stringify(report,null,2));
 if(!report.passed)process.exitCode=1;
}
