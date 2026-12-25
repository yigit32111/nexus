import assert from "node:assert/strict";

// Nearest-rank percentiles. Never mix startup samples with steady-state measurements.
export function percentiles(samples){
  assert.ok(samples.length && samples.every(ms=>Number.isFinite(ms)&&ms>=0));
  if(process.argv.includes("--raw"))return samples;
  const sorted=[...samples].sort((a,b)=>a-b);
  const quantile=q=>Number(sorted[Math.ceil(q*sorted.length)-1].toFixed(3));
  return {n:sorted.length,p50:quantile(.50),p95:quantile(.95)};
}
