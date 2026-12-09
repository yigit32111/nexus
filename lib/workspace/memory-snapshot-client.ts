import {parseMemorySnapshotWrite,parseStoredMemorySnapshot,memoryRevision,type MemorySnapshot} from "./memory-snapshot.ts";
type Result<T>={ok:true;value:T}|{ok:false;reason:"conflict"|"account_changed"|"unavailable"|"invalid"|"unauthorized"|"disabled"|"rate_limited"};
const fail=(reason:Extract<Result<never>,{ok:false}>["reason"]):Result<never>=>({ok:false,reason});
const validAccount=(id:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
async function request(accountId:string,body:MemorySnapshot|undefined,signal?:AbortSignal,fetcher:typeof fetch=fetch):Promise<Result<unknown>>{
 if(!validAccount(accountId))return fail("invalid");
 try{
  const response=await fetcher("/api/memory",{
   method:body?"POST":"GET",credentials:"same-origin",cache:"no-store",redirect:"error",
   headers:{"X-Nexus-Memory-Account":accountId,...(body?{"Content-Type":"application/json"}:{})},
   ...(body?{body:JSON.stringify(body)}:{}),
   signal:signal?AbortSignal.any([signal,AbortSignal.timeout(10000)]):AbortSignal.timeout(10000)
  });
  const payload:unknown=await response.json().catch(()=>null);
  if(response.ok)return {ok:true,value:payload};
  const error=payload&&typeof payload==="object"?(payload as Record<string,unknown>).error:undefined;
  if(response.status===409)return fail(error==="account_changed"?"account_changed":"conflict");
  if(response.status===401)return fail("unauthorized");
  if(response.status===429)return fail("rate_limited");
  if(response.status===503&&error==="disabled")return fail("disabled");
  return fail("unavailable");
 }catch{return fail("unavailable");}
}
/** Explicit read only; never treats a failed read as a missing snapshot. */
export async function loadMemorySnapshot(accountId:string,signal?:AbortSignal,fetcher?:typeof fetch):Promise<Result<MemorySnapshot>>{
 const result=await request(accountId,undefined,signal,fetcher);
 if(!result.ok)return result;
 const empty=result.value&&typeof result.value==="object"&&(result.value as Record<string,unknown>).revision===0&&(result.value as Record<string,unknown>).records instanceof Array&&((result.value as Record<string,unknown>).records as unknown[]).length===0;
 if(empty)return {ok:true,value:{revision:0,records:[]}};
 const snapshot=parseStoredMemorySnapshot(result.value);
 return snapshot?{ok:true,value:snapshot}:fail("invalid");
}
/** One explicit write. Never auto-retry or merge after conflict/uncertain transport. */
export async function saveMemorySnapshot(accountId:string,snapshot:MemorySnapshot,signal?:AbortSignal,fetcher?:typeof fetch):Promise<Result<number>>{
 const valid=parseMemorySnapshotWrite(snapshot);
 if(!valid)return fail("invalid");
 const result=await request(accountId,valid,signal,fetcher);
 if(!result.ok)return result;
 const revision=result.value&&typeof result.value==="object"?memoryRevision((result.value as Record<string,unknown>).revision,false):undefined;
 return revision===valid.revision+1?{ok:true,value:revision}:fail("unavailable");
}
