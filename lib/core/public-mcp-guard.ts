import {FixedWindowRateGate} from "./fixed-window-rate-gate.ts";

const DEFAULT_ORIGIN="https://nexus-ifn5.onrender.com";
/** This public endpoint accepts originless MCP clients. Origin is a browser
 * restriction, not proof of identity. Never derive trust from Host headers. */
export function publicMcpOriginAllowed(origin:string|null,configured?:string){
 if(origin===null)return true;
 const expected=configured??DEFAULT_ORIGIN;
 try{
  const url=new URL(expected);
  return url.protocol==="https:"&&url.origin===expected&&origin===expected;
 }catch{return false;}
}
/** Bounded, process-local overload protection, not a distributed user quota.
 * A global key avoids trusting caller-supplied IP or identity headers. */
export function createPublicMcpGate(maxRequests=120,maxInFlight=8,windowMs=60000){
 const rate=new FixedWindowRateGate(maxRequests,windowMs,1);
 let active=0;
 return {
  acquire(now=Date.now()){
   if(active>=maxInFlight)return {ok:false as const,retryAfter:1};
   if(!rate.allow("public-diagnostics",now))return {ok:false as const,retryAfter:Math.max(1,Math.ceil(windowMs/1000))};
   active++;
   let released=false;
   return {ok:true as const,release(){if(!released){released=true;active--;}}};
  }
 };
}
