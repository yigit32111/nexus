import {weightedHealthPenalty} from "./health-weight.ts";
/** Process-local, bounded, content-free routing observations. No extra model requests. */
type Sample={latency:number;failure:number;samples:number;updated:number;blockedUntil:number;failures:number};
export class ModelHealth {
 private entries=new Map<string,Sample>();
 observe(id:string,success:boolean,ms:number,now=Date.now()){
  if(typeof id!=="string"||!id||id.length>180||typeof success!=="boolean"||!Number.isFinite(ms)||ms<0||!Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-60000)return;
  const old=this.entries.get(id);
  // Ignore out-of-order samples rather than clearing a newer circuit-breaker state.
  if(old&&now<old.updated)return;
  const previous=old&&now-old.updated<3600000?old:undefined;
  const failure=previous?0.75*previous.failure+0.25*Number(!success):Number(!success);
  const latency=previous?0.75*previous.latency+0.25*Math.min(ms,120000):Math.min(ms,120000);
  const samples=Math.min(100,(previous?.samples??0)+1);
  const failures=success?0:Math.min(7,(previous?.failures??0)+1);
  const blockedUntil=success?(previous?.blockedUntil??0):now+15000*2**(failures-1);
  this.entries.delete(id);
  while(this.entries.size>=200){const k=this.entries.keys().next().value;if(k===undefined)break;this.entries.delete(k);}
  this.entries.set(id,{latency,failure,samples,updated:now,blockedUntil,failures});
  return success?0:blockedUntil-now;
 }
 score(id:string,now=Date.now()){
  const s=this.entries.get(id);
  if(!s||now-s.updated>=3600000)return 0;
  return weightedHealthPenalty({samples:s.samples,failure:s.failure,latency:s.latency,ageMs:now-s.updated,maxAgeMs:3600000,failureWeight:4,failureCap:3,latencyScale:15000,latencyCap:2});
 }
 available(id:string,now=Date.now()){return (this.entries.get(id)?.blockedUntil??0)<=now;}
}
export const modelHealth=new ModelHealth();
