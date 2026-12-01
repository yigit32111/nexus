/** A benchmark must use a dedicated non-resetting, limited inference key.
 * Metadata is verified before every paid call; it is never returned to the browser. */
export const BENCHMARK_CAP_MICROUSD=300000;
export const HAIKU_BENCHMARK_MODEL="anthropic/claude-haiku-5.5";
const finiteMoney=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
export function benchmarkKeyRemaining(raw:unknown):number|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const v=(raw as {data?:unknown}).data;
 if(!v||typeof v!=="object"||Array.isArray(v))return null;
 const d=v as Record<string,unknown>;
 if(!finiteMoney(d.limit)||d.limit<=0||d.limit>0.30||d.limit_reset!==null||
    !finiteMoney(d.limit_remaining)||d.limit_remaining>d.limit||
    d.include_byok_in_limit!==true||d.is_management_key!==false||d.is_provisioning_key!==false)return null;
 if(d.expires_at!==null&&d.expires_at!==undefined&&(typeof d.expires_at!=="string"||!(Date.parse(d.expires_at)>Date.now())))return null;
 return Math.floor(d.limit_remaining*1e6);
}
export function dedicatedBenchmarkKey(env:Record<string,string|undefined>){
 const key=env.NEXUS_BENCHMARK_API_KEY?.trim();
 if(env.NEXUS_PAID_BENCHMARK_ENABLED!=="true"||!key||key===env.OPENROUTER_API_KEY?.trim()||key===env.AI_API_KEY?.trim())return null;
 return key;
}
