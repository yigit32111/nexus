/** Discount uncertain and old observations, without treating unknown models as failed. */
export function weightedHealthPenalty(args:{samples:number;failure:number;latency:number;ageMs:number;maxAgeMs:number;failureWeight:number;failureCap:number;latencyScale:number;latencyCap:number}){
 const {samples,failure,latency,ageMs,maxAgeMs,failureWeight,failureCap,latencyScale,latencyCap}=args;
 if(![samples,failure,latency,ageMs,maxAgeMs].every(Number.isFinite)||samples<=0||ageMs<0||ageMs>=maxAgeMs||maxAgeMs<=0)return 0;
 const confidence=samples/(samples+5);
 const recency=1-ageMs/maxAgeMs;
 return -confidence*recency*(Math.min(failureCap,Math.max(0,Math.min(1,failure))*failureWeight)+Math.min(latencyCap,Math.max(0,latency)/latencyScale));
}
