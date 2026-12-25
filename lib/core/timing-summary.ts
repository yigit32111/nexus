export function timingSummary(values:(number|null)[]){
  const sorted=values.filter((x):x is number=>x!==null&&Number.isFinite(x)&&x>=0).sort((a,b)=>a-b);
  const percentile=(p:number)=>sorted[Math.ceil(sorted.length*p)-1]??null;
  return {count:sorted.length,p50:percentile(.5),p95:percentile(.95)};
}
