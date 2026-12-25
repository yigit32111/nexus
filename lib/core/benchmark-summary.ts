import {timingSummary as timing} from "./timing-summary.ts";
import {MODEL_BENCHMARK_CASES} from "./model-benchmark.ts";

type Sample = {
  caseId:string;model:string|null;measured:boolean;passed:boolean;
  firstTokenMs:number|null;totalMs:number|null;costMicrousd:number|null;
};

export function benchmarkSummary(samples:Sample[]){
  const measured=samples.filter(s=>s.measured);
  const costs=samples.map(s=>s.costMicrousd).filter((x):x is number=>x!==null&&Number.isSafeInteger(x)&&x>=0);
  const groups=new Map<string,{model:string;category:typeof MODEL_BENCHMARK_CASES[number]["category"];count:number;passed:number}>();
  for(const sample of measured){
    const category=MODEL_BENCHMARK_CASES.find(c=>c.id===sample.caseId)?.category;
    if(!category||!sample.model)continue;
    const key=sample.model+":"+category;
    const group=groups.get(key)??{model:sample.model,category,count:0,passed:0};
    group.count++;
    if(sample.passed)group.passed++;
    groups.set(key,group);
  }
  return {
    groups:[...groups.values()],missing:samples.length-measured.length,
    first:timing(measured.map(s=>s.firstTokenMs)),total:timing(measured.map(s=>s.totalMs)),
    costCount:costs.length,knownCost:costs.length?costs.reduce((a,b)=>a+b,0):null,
  };
}
