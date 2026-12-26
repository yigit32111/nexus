import type {WebSource} from "./web-source.ts";
type Failure="timeout"|"cancelled"|"cooldown"|"rate_limit"|"unavailable"|"quota";
type Input={providerId:"tavily"|"brave";query:string;locale:string;timeout:number;maxResults:number;abortSignal:AbortSignal;estimatedCost:number|null;budget?:number};
type Health={failures:number;until:number};
const health=new Map<Input["providerId"],Health>();
export function retryDelay(value:string|null,failures:number,now=Date.now()){
 const seconds=value&&/^\d+$/.test(value)?Number(value)*1000:Date.parse(value??"")-now;
 const backoff=500*2**Math.min(8,failures)+Math.floor(Math.random()*500);
 return Math.min(3600000,Math.max(backoff,Number.isFinite(seconds)?seconds:0));
}
// No replay of a potentially billable search. Backoff applies to subsequent calls.
export async function runSearchProvider(input:Input,search:(signal:AbortSignal,fetcher:typeof fetch)=>Promise<WebSource[]>,transport=fetch){
 const {providerId,abortSignal,estimatedCost}=input;
 const started=performance.now(),prior=health.get(providerId);
 let dispatched=false;
 const result=(sources:WebSource[],errorType?:Failure)=>({providerId,sources,estimatedCost,dispatched,actualCost:null,latency:performance.now()-started,errorType});
 if(abortSignal.aborted)return result([],"cancelled");
 if(input.budget!==undefined&&(estimatedCost===null||estimatedCost>input.budget))return result([],"quota");
 if(prior&&prior.until>Date.now())return result([],"cooldown");
 const timeout=AbortSignal.timeout(input.timeout);
 const signal=AbortSignal.any([timeout,abortSignal]);
 let retry:string|null=null,limited=false;
 const guarded:typeof fetch=async(url,init)=>{
  signal.throwIfAborted();
  dispatched=true;
  const response=await transport(url,{...init,signal:init?.signal?AbortSignal.any([signal,init.signal]):signal});
  if(!response.ok){
   limited=response.status===429;retry=response.headers.get("retry-after");
   void response.body?.cancel().catch(()=>{});
   throw Error("search failed");
  }
  return response;
 };
 const stop=Promise.withResolvers<never>();
 const abort=()=>stop.reject(Error("aborted"));
 signal.addEventListener("abort",abort,{once:true});
 try{
  const rows=await Promise.race([search(signal,guarded),stop.promise]);
  if(signal.aborted)throw Error("aborted");
  if(health.get(providerId)===prior)health.delete(providerId);
  return result(rows.slice(0,input.maxResults));
 }catch{
  if(abortSignal.aborted)return result([],"cancelled");
  const failures=(health.get(providerId)?.failures??0)+1;
  health.set(providerId,{failures,until:Date.now()+retryDelay(retry,failures)});
  return result([],timeout.aborted?"timeout":limited?"rate_limit":"unavailable");
 }finally{signal.removeEventListener("abort",abort);}
}

// Operator estimates are integer micro-USD per request, never an invoice.
// Resolve this once per turn so a failure cannot trigger another paid adapter.
export function searchPolicy(env:Readonly<Record<string,string|undefined>>){
 const price=(value:string|undefined)=>value&&/^[1-9]\d{0,8}$/.test(value)?Number(value):null;
 const cap=env.NEXUS_RESEARCH_BUDGET_MICRO_USD;
 const budget=cap===undefined||cap===""?undefined:price(cap)??0;
 const providers=[
  {id:"tavily" as const,enabled:env.NEXUS_TAVILY_ENABLED==="true"&&!!env.TAVILY_API_KEY?.trim(),cost:price(env.NEXUS_TAVILY_BASIC_MICRO_USD)},
  {id:"brave" as const,enabled:!!env.BRAVE_SEARCH_API_KEY?.trim(),cost:price(env.NEXUS_BRAVE_CONTEXT_MICRO_USD)}
 ];
 const available=providers.filter(p=>p.enabled&&(budget===undefined||p.cost!==null&&p.cost<=budget));
 // Preserve the original provider preference unless a priced alternative is explicitly configured.
 if(available.every(p=>p.cost!==null))available.sort((a,b)=>Number(a.cost)-Number(b.cost));
 const first=available[0];
 const selected=first&&(health.get(first.id)?.until??0)>Date.now()
   ?available.find(p=>p.cost!==null&&(health.get(p.id)?.until??0)<=Date.now()):first;
 const provider=selected?.id??"public";
 const estimatedCost=selected?.cost??null;
 const keyedRounds=!selected?0:budget===undefined?2:Math.min(2,Math.floor(budget/Number(estimatedCost)));
 return {provider,estimatedCost,keyedRounds,allowNative:budget===undefined,
  cacheScope:JSON.stringify(["cost-v1",provider,keyedRounds,budget,estimatedCost])};
}
export type SearchPolicy=ReturnType<typeof searchPolicy>;
