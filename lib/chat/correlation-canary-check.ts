import {openRouterGenerationId} from "./provider-generation-id.ts";
import type {VerifiedGenerationCost} from "./provider-cost-verification.ts";
type Usage={id:string;user_id:string;model:string;provider:string;feature:string;cost_microusd:unknown};
type Link={operation_id:string;provider_generation_id:string};
type Status="no_candidate"|"unlinked"|"unverified"|"cost_mismatch"|"verified";
export type CorrelationCanaryReport={mode:"owner_free_metadata";status:Status};
const report=(status:Status):CorrelationCanaryReport=>({mode:"owner_free_metadata",status});
/** No generation, financial mutation or identity disclosure. Check only a recent
 * trusted owner usage row with a free model and explicit zero reported cost. */
export async function checkOwnerFreeCorrelation(owner:string,usage:Usage|null,link:Link|null,lookup:(id:string,model:string,signal:AbortSignal)=>Promise<VerifiedGenerationCost>,signal:AbortSignal):Promise<CorrelationCanaryReport>{
 if(signal.aborted)return report("unverified");
 if(!usage||usage.user_id!==owner||usage.provider!=="OPENROUTER"||usage.feature!=="chat"||usage.cost_microusd!==0||
    typeof usage.model!=="string"||usage.model.length>180||! /^[a-z0-9._-]+\/[a-z0-9._-]+:free$/i.test(usage.model))return report("no_candidate");
 if(!link||link.operation_id!==usage.id)return report("unlinked");
 const id=openRouterGenerationId(link.provider_generation_id);
 if(!id)return report("unlinked");
 try{
  const evidence=await lookup(id,usage.model,signal);
  if(signal.aborted||!evidence.verified)return report("unverified");
  return report(evidence.costMicrousd===0?"verified":"cost_mismatch");
 }catch{return report("unverified");}
}
