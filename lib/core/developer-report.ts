import type {BenchmarkReport} from "./live-vector-benchmark.ts";
// Explicitly published fictional test results only. Volatile per-process store, ten minute TTL.
type SharedReport={report:BenchmarkReport;expiresAt:number};
const state=globalThis as typeof globalThis&{__nexusDeveloperReport?:SharedReport;__nexusDeveloperReportEpoch?:number};
export const publicationEpoch=()=>state.__nexusDeveloperReportEpoch??0;
export function publishBenchmark(report:BenchmarkReport,epoch:number,now=Date.now()){
 if(epoch!==publicationEpoch())return false;
 state.__nexusDeveloperReport={report,expiresAt:now+600000};return true;
}
export function clearBenchmark(){delete state.__nexusDeveloperReport;state.__nexusDeveloperReportEpoch=publicationEpoch()+1;}
export function readBenchmark(now=Date.now()){
 const entry=state.__nexusDeveloperReport;
 if(!entry||entry.expiresAt<=now){delete state.__nexusDeveloperReport;return null;}
 return {report:entry.report,expiresAt:new Date(entry.expiresAt).toISOString()};
}
