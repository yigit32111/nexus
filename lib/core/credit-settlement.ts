/** Retrying a known-cost idempotent settlement is safe; never infer zero from missing usage. */
export type SettlementResult="settled"|"unknown_cost"|"pending";
export type SettlementRpc=(cost:number)=>Promise<{error?:{code?:string}|null}>;
export function knownMicroUsd(value:unknown):value is number{
 return typeof value==="number"&&Number.isSafeInteger(value)&&value>=0&&value<=1_000_000_000_000;
}
export async function settleKnownCost(cost:unknown,rpc:SettlementRpc):Promise<SettlementResult>{
 if(!knownMicroUsd(cost))return "unknown_cost";
 for(let attempt=0;attempt<3;attempt++){
  try{
   const result=await rpc(cost);
   if(!result.error)return "settled";
   // SQL validation/settlement conflicts cannot be corrected by replay.
   const code=result.error.code??"";
   if(/^(?:22|23|28|42|P0001)/.test(code))return "pending";
  }catch{/* A response may be lost after commit; the same-cost RPC is idempotent. */}
 }
 return "pending";
}
export function paidRejectionCost(status:number):number|undefined{
 // Only explicit pre-generation rejection responses; ambiguous timeouts/5xx stay unresolved.
 return [400,401,402,403,404,422,429].includes(status)?0:undefined;
}
