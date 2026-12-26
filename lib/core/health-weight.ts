/** Discount uncertain and old observations, without treating unknown models as failed. */
export function weightedHealthPenalty(args:{samples:number;failure:number;latency:number;ageMs:number;maxAgeMs:number;failureWeight:number;failureCap:number;latencyScale:number;latencyCap:number}){
 const {samples,failure,latency,ageMs,maxAgeMs,failureWeight,failureCap,latencyScale,latencyCap}=args;
 if(![samples,failure,latency,ageMs,maxAgeMs].every(Number.isFinite)||samples<=0||ageMs<0||ageMs>=maxAgeMs||maxAgeMs<=0)return 0;
 const confidence=samples/(samples+5);
 const recency=1-ageMs/maxAgeMs;
 return -confidence*recency*(Math.min(failureCap,Math.max(0,Math.min(1,failure))*failureWeight)+Math.min(latencyCap,Math.max(0,latency)/latencyScale));
}


/** Persistent observations overlap the local stream. Avoid adding the same failures twice.
 * Take the stronger valid penalty conservatively; neither channel awards a quality bonus.
 */
export function combinedHealthPenalty(local:number,persistent:number){
 const valid=(n:number)=>Number.isFinite(n)?Math.min(0,Math.max(-5,n)):0;
 return Math.min(valid(local),valid(persistent));
}

/** Strict telemetry boundary; malformed or future samples are treated as unknown. */
export function persistedHealthPenalty(row:unknown,now=Date.now()){
 if(!row||typeof row!=="object"||!Number.isFinite(now))return 0;
 const r=row as Record<string,unknown>;
 if(typeof r.samples!=="number"||!Number.isSafeInteger(r.samples)||r.samples<3||
    typeof r.latency_ms!=="number"||!Number.isFinite(r.latency_ms)||r.latency_ms<0||r.latency_ms>120000||
    typeof r.failure_rate!=="number"||!Number.isFinite(r.failure_rate)||r.failure_rate<0||r.failure_rate>1||
    typeof r.updated_at!=="string")return 0;
 const ageMs=now-Date.parse(r.updated_at);
 return weightedHealthPenalty({samples:r.samples,failure:r.failure_rate,latency:r.latency_ms,ageMs,maxAgeMs:86400000,failureWeight:3,failureCap:2,latencyScale:8000,latencyCap:1.5});
}
