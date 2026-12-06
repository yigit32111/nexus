import {chromium} from "playwright";
import {createInterface} from "node:readline/promises";
import {performance} from "node:perf_hooks";
import {hostedSnapshotAcceptance} from "./hosted-snapshot-acceptance-lib.mjs";
import {stageConfig,stageAccount,providerCases,providerResult} from "./full-system-stage-lib.mjs";
// Fixed loopback target; never accepts a production or arbitrary URL.
const origin="http://127.0.0.1:3002";
const config=stageConfig(process.env);
const report={mode:"isolated_stage",checks:[],providerCalls:0,sourceAccuracyManuallyReviewed:false};
let browser,terminal;
try{
 if(!config)throw Error("Confirm isolated staging, exact build and two distinct disposable accounts.");
 terminal=createInterface({input:process.stdin,output:process.stdout});
 const answer=await terminal.question("Confirm this local server uses ONLY a dedicated test database, no live payment keys, and disposable test accounts. Type ISOLATED: ");
 if(answer!=="ISOLATED")throw Error("Isolated staging not confirmed.");
 browser=await chromium.launch({headless:false});
 const sessions=[];
 for(const label of ["A","B"]){
  const context=await browser.newContext();
  const page=await context.newPage();
  await page.goto(origin+"/login",{waitUntil:"domcontentloaded"});
  await terminal.question("Sign in to disposable staging account "+label+" in the browser; press Enter. Do not enter credentials here. ");
  sessions.push({request:async(path,{method,headers,body})=>{
   const response=await context.request.fetch(origin+path,{method,headers:{...headers,Origin:origin,...(body===undefined?{}:{"Content-Type":"application/json"})},...(body===undefined?{}:{data:body}),timeout:45000,maxRedirects:0,maxRetries:0});
   try{
    const type=response.headers()["content-type"]??"";
    return {status:response.status(),body:type.includes("application/json")?await response.json():null,buildCommit:response.headers()["x-nexus-build-commit"]};
   }finally{await response.dispose();}
  }});
 }
 const [a,b]=sessions;
 const preflight=async()=>{
  const statuses=await Promise.all([a,b].map(s=>s.request("/api/status",{method:"GET",headers:{}})));
  const builds=await Promise.all([a,b].map(s=>s.request("/manifest.webmanifest",{method:"GET",headers:{}})));
  return stageAccount(statuses[0],config.a)&&stageAccount(statuses[1],config.b)&&builds.every(r=>r.status===200&&r.buildCommit===config.commit);
 };
 if(!await preflight())throw Error("Staging identity, Free entitlements, disabled payments or exact build could not be verified.");
 report.checks.push({name:"distinct_real_free_sessions",passed:true});
 const snapshots=await hostedSnapshotAcceptance({a,b,expectedA:config.a,expectedB:config.b,expectedCommit:config.commit,confirmed:true});
 report.checks.push({name:"memory_canvas_isolation",passed:snapshots.passed,details:snapshots.checks});
 if(!snapshots.passed)throw Error("Snapshot acceptance failed; inspect disposable accounts only.");
 if(config.freeProvider){
  for(const test of providerCases){
   if(!await preflight())throw Error("Staging preflight changed.");
   const start=performance.now();
   report.providerCalls++;
   const result=await a.request("/api/chat",{method:"POST",headers:{},body:{model:"auto",stream:false,messages:[{role:"user",content:test.query}],preferences:{memoryMode:"off",webAccess:test.web,webSearch:test.id==="research",thinkingMode:"fast",responseCache:false,searchCache:false,multiStepResearch:false}}});
   const evidence=providerResult(test,result);
   report.checks.push({name:test.id,elapsedMs:Math.round(performance.now()-start),...evidence});
   // No retries; stop on unknown cost or failed measurement.
   if(!evidence.passed)throw Error("Provider acceptance failed or cost was not verified.");
  }
 }else report.checks.push({name:"real_provider",status:"not_run"});
 report.checks.push({name:"same_stage_at_finish",passed:await preflight()});
}catch{report.checks.push({name:"stage_stopped",passed:false});console.error("Staging acceptance stopped. No retries. Inspect only disposable accounts if a write occurred.");}
finally{
 terminal?.close();await browser?.close();
 report.passed=report.checks.every(x=>x.passed===true);
 console.log(JSON.stringify(report,null,2));
 if(!report.passed)process.exitCode=1;
}
