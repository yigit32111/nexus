/** A benchmark must use a dedicated non-resetting, limited inference key.
 * Metadata is verified before every paid call; it is never returned to the browser. */
export const BENCHMARK_CAP_MICROUSD=300000;
export const HAIKU_BENCHMARK_MODEL="anthropic/claude-haiku-5.5";
const finiteMoney=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
export type KeyBudgetCheck={ok:true;remainingMicrousd:number}|{ok:false;reason:"invalid_metadata"|"limit_invalid"|"limit_reset"|"remaining_invalid"|"byok_not_included"|"key_type"|"key_expired"|"budget_empty"};
export function checkBenchmarkKey(raw:unknown):KeyBudgetCheck{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return {ok:false,reason:"invalid_metadata"};
 const v=(raw as {data?:unknown}).data;
 if(!v||typeof v!=="object"||Array.isArray(v))return {ok:false,reason:"invalid_metadata"};
 const d=v as Record<string,unknown>;
 if(!finiteMoney(d.limit)||d.limit<=0||d.limit>0.30)return {ok:false,reason:"limit_invalid"};
 if(d.limit_reset!==null)return {ok:false,reason:"limit_reset"};
 if(!finiteMoney(d.limit_remaining)||d.limit_remaining>d.limit)return {ok:false,reason:"remaining_invalid"};
 if(d.include_byok_in_limit!==true)return {ok:false,reason:"byok_not_included"};
 if(d.is_management_key!==false||d.is_provisioning_key!==false)return {ok:false,reason:"key_type"};
 if(d.expires_at!==null&&d.expires_at!==undefined&&(typeof d.expires_at!=="string"||!(Date.parse(d.expires_at)>Date.now())))return {ok:false,reason:"key_expired"};
 const remainingMicrousd=Math.floor(d.limit_remaining*1e6);
 return remainingMicrousd>0?{ok:true,remainingMicrousd}:{ok:false,reason:"budget_empty"};
}
export function benchmarkKeyRemaining(raw:unknown):number|null{
 const check=checkBenchmarkKey(raw);
 // Keep the existing zero-budget contract; execution still rejects zero.
 return check.ok?check.remainingMicrousd:check.reason==="budget_empty"?0:null;
}
export function dedicatedBenchmarkKey(env:Record<string,string|undefined>){
 const key=env.NEXUS_BENCHMARK_API_KEY?.trim();
 if(env.NEXUS_PAID_BENCHMARK_ENABLED!=="true"||!key||key===env.OPENROUTER_API_KEY?.trim()||key===env.AI_API_KEY?.trim())return null;
 return key;
}
