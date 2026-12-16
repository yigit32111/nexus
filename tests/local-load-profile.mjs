import {scenarios} from "./local-load-scenarios.mjs";
/** Fixed local-only profiles. The expanded profiles represent logical clients
 * issuing one request each; they are not simultaneous authenticated users. */
export function loadProfile(name){
 const options={default:{requests:8*scenarios.length,concurrency:8}, "100":{requests:100,concurrency:16},"1000":{requests:1000,concurrency:32}};
 if(!Object.hasOwn(options,name))throw Error("Unknown fixed load profile");
 const {requests,concurrency}=options[name];
 return {name,concurrency,jobs:Array.from({length:requests},(_,i)=>scenarios[i%scenarios.length])};
}
export function loadSummary(profile,durations,failures,elapsedMs){
 const sorted=[...durations].sort((a,b)=>a-b);
 const percentile=p=>sorted.length?Math.round(sorted[Math.ceil(sorted.length*p)-1]):null;
 return {test:"local-concurrency",profile:profile.name,plannedRequests:profile.jobs.length,requests:sorted.length,concurrency:profile.concurrency,failures,passed:failures===0&&sorted.length===profile.jobs.length,elapsedMs:Math.round(elapsedMs),requestsPerSecond:elapsedMs>0?Math.round(sorted.length*100000/elapsedMs)/100:null,p50Ms:percentile(.5),p95Ms:percentile(.95),p99Ms:percentile(.99),maxMs:sorted.length?Math.round(sorted.at(-1)):null,providerTested:false,realAccountsTested:false};
}
