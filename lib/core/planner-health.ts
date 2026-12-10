import {ModelHealth} from "./model-health.ts";
/** Separate auxiliary-classification observations from answer quality and latency.
 * Process-local, bounded and content-free. A timeout cannot cause repeated
 * planner delays; an answer request to the same model remains unaffected.
 */
export class PlannerHealth {
 private health=new ModelHealth();
 private cooldown=new Map<string,number>();
 observe(id:string,outcome:{decision:unknown;reason?:string;latencyMs:number},now=Date.now()){
  if(typeof id!=="string"||!id||id.length>180||!Number.isFinite(outcome.latencyMs)||outcome.latencyMs<0||!Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-60000)return;
  const reason=outcome.reason;
  // Client cancellation, price/quota gating and account-wide rate limits are not model failures.
  if(!outcome.decision&&!["timeout","network","provider_error","invalid_response","invalid_decision","incomplete","model_mismatch"].includes(reason??""))return;
  const backoff=this.health.observe(id,Boolean(outcome.decision),outcome.latencyMs,now);
  for(const [key,until] of this.cooldown)if(until<=now)this.cooldown.delete(key);
  if(!outcome.decision){
   const duration=reason==="timeout"||reason==="invalid_response"||reason==="invalid_decision"||reason==="incomplete"||reason==="model_mismatch"?60000:15000;
   this.cooldown.delete(id);
   while(this.cooldown.size>=200){const key=this.cooldown.keys().next().value;if(key===undefined)break;this.cooldown.delete(key);}
   this.cooldown.set(id,now+duration);
   return Math.max(duration,backoff??0);
  }
  // In-flight successful requests do not clear a newer cooldown.
 }
 available(id:string,now=Date.now()){return (this.cooldown.get(id)??0)<=now&&this.health.available(id,now);}
 score(id:string,now=Date.now()){return this.health.score(id,now);}
}
