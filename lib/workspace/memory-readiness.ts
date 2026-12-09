/** Readiness checks must not fetch real records or create a snapshot. */
type Checks={emptyRead:()=>Promise<boolean>;invalidWriteRejected:()=>Promise<boolean>};
export async function runMemoryReadiness(checks:Checks){
 const check=async(fn:()=>Promise<boolean>)=>{try{return (await fn())===true;}catch{return false;}};
 const table=await check(checks.emptyRead);
 const routine=await check(checks.invalidWriteRejected);
 return {table,routine,passed:table&&routine};
}
