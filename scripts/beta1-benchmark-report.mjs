/** Offline benchmark review: no network, provider calls, or routing/entitlement modifications. */
import {readFileSync,statSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {MODEL_BENCHMARK_CASES} from "../lib/core/model-benchmark.ts";

const CASES=new Map(MODEL_BENCHMARK_CASES.map(c=>[c.id,c.category]));
const MODES=new Set(["auto_chat","isolated_provider_stream"]);
const MIN_REPEATS=2, MAX_ROWS=2000, MAX_BYTES=1024*1024;
const countOrNull=v=>v==null?null:Number.isSafeInteger(v)&&v>=0&&v<=1_000_000_000?v:undefined;
const modelId=v=>typeof v==="string"&&v.length<=180&&/^[a-z0-9._-]+\/[a-z0-9._:-]+$/i.test(v);

function parseObservation(row,index,seen){
 const error=()=>new Error(`Invalid observation at index ${index}`);
 if(!row||typeof row!=="object"||Array.isArray(row)||!CASES.has(row.caseId)||!MODES.has(row.mode)||
    typeof row.sampleId!=="string"||!/^[a-zA-Z0-9_-]{1,64}$/.test(row.sampleId)||seen.has(row.sampleId)||
    typeof row.measured!=="boolean"||typeof row.passed!=="boolean"||(!row.measured&&row.passed))throw error();
 if(row.model!=null&&!modelId(row.model)||row.measured&&!modelId(row.model))throw error();
 if(row.category!==undefined&&row.category!==CASES.get(row.caseId))throw error();
 const totalMs=countOrNull(row.totalMs),firstTokenMs=countOrNull(row.firstTokenMs),costMicrousd=countOrNull(row.costMicrousd);
 if([totalMs,firstTokenMs,costMicrousd].includes(undefined)||firstTokenMs!==null&&totalMs!==null&&firstTokenMs>totalMs)throw error();
 seen.add(row.sampleId);
 return {caseId:row.caseId,category:CASES.get(row.caseId),mode:row.mode,model:row.model??null,measured:row.measured,passed:row.passed,totalMs,firstTokenMs,costMicrousd};
}
function percentiles(values){
 const sorted=values.filter(v=>v!==null).sort((a,b)=>a-b);
 const at=p=>sorted.length?sorted[Math.ceil(p*sorted.length)-1]:null;
 return {samples:sorted.length,missing:values.length-sorted.length,p50:at(.5),p95:at(.95)};
}
function summarize(rows){
 const measured=rows.filter(r=>r.measured),passed=measured.filter(r=>r.passed).length;
 // Cost observations from unmeasured attempts still represent possible billable work.
 const costs=rows.map(r=>r.costMicrousd),known=costs.filter(v=>v!==null);
 return {attempted:rows.length,measured:measured.length,unmeasured:rows.length-measured.length,passed,
  accuracyMeasured:measured.length?passed/measured.length:null,
  firstTokenMs:percentiles(measured.map(r=>r.firstTokenMs)),totalMs:percentiles(measured.map(r=>r.totalMs)),
  costMicrousd:{knownSamples:known.length,unknownSamples:costs.length-known.length,knownSubtotal:known.length?known.reduce((a,b)=>a+b,0):null,...percentiles(costs)}};
}
/** Groups actual model and execution surface separately; never recommends or enables a model. */
export function reportBenchmarkObservations(value){
 if(!Array.isArray(value)||value.length>MAX_ROWS)throw new Error("Expected an array of at most 2000 benchmark observations");
 const seen=new Set(), observations=value.map((row,index)=>parseObservation(row,index,seen));
 const index=new Map();
 for(const row of observations){const key=JSON.stringify([row.mode,row.model]);if(!index.has(key))index.set(key,[]);index.get(key).push(row);}
 const groups=Array.from(index.values(),rows=>{
  const {mode,model}=rows[0],summary=summarize(rows);
  const coverage=Array.from(CASES,([caseId])=>{
   const caseRows=rows.filter(r=>r.caseId===caseId&&r.measured),passed=caseRows.filter(r=>r.passed).length;
   return {caseId,measured:caseRows.length,passed,accuracy:caseRows.length?passed/caseRows.length:null};
  });
  const categories=Object.fromEntries([...new Set(CASES.values())].map(category=>[category,summarize(rows.filter(r=>r.category===category))]));
  const casesWithMinimumRepeats=coverage.filter(c=>c.measured>=MIN_REPEATS).length;
  const fullCoverage=casesWithMinimumRepeats===CASES.size;
  const caseAccuracies=coverage.map(c=>c.accuracy).filter(v=>v!==null);
  return {mode,model,summary,categories,coverage,casesWithMinimumRepeats,
   accuracyPerMeasuredCase:caseAccuracies.length?caseAccuracies.reduce((a,b)=>a+b,0)/caseAccuracies.length:null,
   fullCoverage,
   comparisonInputsComplete:model!==null&&fullCoverage&&summary.unmeasured===0&&summary.firstTokenMs.missing===0&&summary.totalMs.missing===0&&summary.costMicrousd.unknownSamples===0};
 });
 const modes=Object.fromEntries([...MODES].map(mode=>{
  const rows=observations.filter(row=>row.mode===mode);
  return [mode,{...summarize(rows),unresolvedModel:rows.filter(row=>row.model===null).length}];
 }));
 return {provenance:"operator_supplied_not_verified",caseCount:CASES.size,minimumRepeats:MIN_REPEATS,attempts:observations.length,modes,groups};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  if(process.argv.length!==3)throw new Error("Usage: node --experimental-strip-types scripts/beta1-benchmark-report.mjs observations.json");
  const file=process.argv[2],stats=statSync(file);
  if(!stats.isFile()||stats.size>MAX_BYTES)throw new Error("Expected a local JSON file of at most 1 MiB");
  const bytes=readFileSync(file);
  if(bytes.length>MAX_BYTES)throw new Error("Benchmark observation file is too large");
  process.stdout.write(JSON.stringify(reportBenchmarkObservations(JSON.parse(bytes.toString("utf8"))),null,2)+"\n");
 }catch{process.stderr.write("Invalid or missing benchmark observation file. Use the documented local JSON format.\n");process.exitCode=1;}
}
