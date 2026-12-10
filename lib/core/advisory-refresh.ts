/** Advisory telemetry may improve ranking, but must not block verified catalog routing.
 * The underlying refresh is shared and already bounded by its transport timeouts.
 * A late rejection is handled even after the caller stops waiting. */
export async function waitForAdvisoryRefresh(refresh:()=>Promise<unknown>,budgetMs:number):Promise<void>{
 if(!Number.isFinite(budgetMs)||budgetMs<=0)return;
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  const refreshResult=Promise.resolve().then(refresh).then(()=>{},()=>{});
  await Promise.race([refreshResult,new Promise<void>(resolve=>{timer=setTimeout(resolve,Math.min(1000,budgetMs));})]);
 }finally{if(timer!==undefined)clearTimeout(timer);}
}
