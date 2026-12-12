// Same inputs as CI, two separate production builds on loopback. No auth,
// no redirects, no calls to inference. Both must have memory enabled.
import {scenarios} from "../tests/local-load-scenarios.mjs";
import {performance} from "node:perf_hooks";
const versions=[2,3];
const total=8*scenarios.length;
const rounds=[];
async function measure(version,clients,phase){
 let cursor=0;
 const results=[];
 const started=performance.now();
 await Promise.all(Array.from({length:clients},async()=>{
  while(cursor<total){
   const index=cursor++;
   const job=scenarios[index%scenarios.length];
   const allowed=job.path==="/api/memory"?[401]:job.allowed;
   const start=performance.now();
   try{
    const res=await fetch("http://127.0.0.1:"+(3210+version)+job.path,{
      method:job.method,redirect:"manual",signal:AbortSignal.timeout(15000),
      ...(job.method==="POST"?{headers:{"Content-Type":"application/json"},body:JSON.stringify(job.body||{})}:{})
    });
    const bytes=(await res.arrayBuffer()).byteLength;
    results.push({index,ms:performance.now()-start,status:res.status,bytes,ok:allowed.includes(res.status)});
   }catch(e){results.push({index,ms:performance.now()-start,ok:false,error:e.name});}
  }
 }));
 const elapsed=performance.now()-started;
 const sorted=results.map(x=>x.ms).sort((a,b)=>a-b);
 const quantile=p=>sorted[Math.ceil(total*p)-1];
 const stats={version,clients,phase,elapsed,requests:total,errors:results.filter(x=>!x.ok).length,
  p50:quantile(.5),p95:quantile(.95),p99:quantile(.99),max:sorted.at(-1)};
 console.error(version,clients,phase,"p95",stats.p95.toFixed(1),"failures",stats.errors);
 rounds.push({...stats,results});
}
for(const v of versions)await measure(v,8,"warmup");
if(!process.argv.includes("--warmup")){
 for(let i=0;i<4;i++)for(const v of i%2?[3,2]:versions)await measure(v,8,"pair"+i);
 for(const clients of [1,5,10,25,50,100])for(const v of versions)await measure(v,clients,"ramp");
}
console.log(JSON.stringify({paths:scenarios.map(s=>s.method+" "+s.path),rounds}));
if(rounds.some(x=>x.errors))process.exitCode=1;
