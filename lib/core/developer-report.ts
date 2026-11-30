import type {BenchmarkReport} from "./live-vector-benchmark.ts";
// Explicitly published fictional test results only. Volatile per-process store, ten minute TTL.
type SharedReport={report:BenchmarkReport;expiresAt:number};
const state=globalThis as typeof globalThis&{__nexusDeveloperReport?:SharedReport};
export function publishBenchmark(report:BenchmarkReport,now=Date.now()){
 state.__nexusDeveloperReport={report,expiresAt:now+600000};
}
export function clearBenchmark(){delete state.__nexusDeveloperReport;}
export function readBenchmark(now=Date.now()){
 const entry=state.__nexusDeveloperReport;
 if(!entry||entry.expiresAt<=now){clearBenchmark();return null;}
 return {report:entry.report,expiresAt:new Date(entry.expiresAt).toISOString()};
}
