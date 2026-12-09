import type {UsageRecord} from "./cost-intelligence.ts";
export const ranges=[1,4,24,168,720] as const;
export type Range=typeof ranges[number];
const number=(v:unknown)=>{const n=typeof v==="number"?v:typeof v==="string"&&/^\d{1,16}$/.test(v)?Number(v):NaN;return Number.isSafeInteger(n)&&n>=0?n:null};
export function dashboardMetrics(rows:readonly UsageRecord[],now:string,hours:Range,model="",query=""){
 const end=Date.parse(now),start=end-hours*3600000;
 const selected=rows.flatMap(r=>{
  const date=typeof r.created_at==="string"?Date.parse(r.created_at):NaN;
  if(!Number.isFinite(date)||date<start||date>end)return [];
  const name=typeof r.model==="string"&&r.model.trim()?r.model.slice(0,160):"Bilinmeyen model";
  if(model&&name!==model||query&&!name.toLocaleLowerCase("tr").includes(query.toLocaleLowerCase("tr")))return [];
  return [{date,model:name,input:number(r.prompt_tokens),output:number(r.completion_tokens),cost:number(r.cost_microusd)}];
 });
 const bucketCount=hours<=4?hours*4:hours===24?24:hours===168?7:30;
 const buckets=Array.from({length:bucketCount},(_,i)=>({time:start+i*(end-start)/bucketCount,records:0}));
 const models=new Map<string,number>();let input=BigInt(0),output=BigInt(0),cost=BigInt(0),unknownCost=0,unknownTokens=0;
 for(const r of selected){
  input+=BigInt(r.input??0);output+=BigInt(r.output??0);cost+=BigInt(r.cost??0);
  if(r.cost===null)unknownCost++;if(r.input===null||r.output===null)unknownTokens++;
  models.set(r.model,(models.get(r.model)??0)+1);
  buckets[Math.min(bucketCount-1,Math.floor((r.date-start)/(end-start)*bucketCount))].records++;
 }
 return {selected,buckets,models:[...models].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])),input,output,cost,unknownCost,unknownTokens};
}
