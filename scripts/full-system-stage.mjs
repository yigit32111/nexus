import {chromium} from "playwright";
import {createInterface} from "node:readline/promises";
import {performance} from "node:perf_hooks";
import {stageLoginPair,stagingWorkflowApproval} from "./full-system-stage-accounts-lib.mjs";
import {mkdir,writeFile} from "node:fs/promises";
import {hostedSnapshotAcceptance} from "./hosted-snapshot-acceptance-lib.mjs";
import {stageConfig,stageAccount,providerCases,providerResult,stageStreamPayload} from "./full-system-stage-lib.mjs";
// Fixed loopback target; never accepts a production or arbitrary URL.
const origin="http://127.0.0.1:3002";
const config=stageConfig(process.env);
const report={mode:"isolated_stage",commit:config?.commit??null,scope:config?.providerOnly?"provider":"all",realProviderSelected:config?.freeProvider===true,checks:[],chatRequests:0,sourceAccuracyManuallyReviewed:false,externalSearchCostVerified:false};
let browser,terminal;
try{
 if(!config||process.env.NEXUS_TEST_STAGE_LAUNCHED!=="yes")throw Error("Use the isolated staging launcher with two distinct disposable accounts.");
 const pair=stageLoginPair(process.env);
 const workflowApproved=stagingWorkflowApproval(process.env);
 if(workflowApproved&&!pair)throw Error("Workflow requires synthetic login.");
 if(!workflowApproved){
  terminal=createInterface({input:process.stdin,output:process.stdout});
  const answer=await terminal.question("Confirm this local server uses ONLY a dedicated test database, no live payment keys, and disposable test accounts. Type ISOLATED: ");
  if(answer!=="ISOLATED")throw Error("Isolated staging not confirmed.");
  if(config.freeProvider){
   const budget=await terminal.question("Confirm dedicated provider-side zero-spend credentials, disabled paid search/embedding and at most six sequential chat requests. Type FREE: ");
   if(budget!=="FREE")throw Error("Provider budget not confirmed.");
  }
 }
 // Only generated synthetic credentials are automated; normal login UI is used.
 browser=await chromium.launch({headless:Boolean(pair)});
 const sessions=[];
 for(const label of ["A","B"]){
  const context=await browser.newContext();
  const page=await context.newPage();
  await page.goto(origin+"/login",{waitUntil:"domcontentloaded"});
  if(pair){
   const account=pair[label==="A"?0:1];
   await page.locator("#auth-email").fill(account.email);
   await page.locator("#auth-password").fill(account.password);
   await page.getByRole("button",{name:"GİRİŞ YAP",exact:true}).click();
   await page.waitForURL(url=>url.origin===origin&&url.pathname==="/",{timeout:30000});
  }else await terminal.question("Sign in to disposable staging account "+label+" in the browser; press Enter. Do not enter credentials here. ");
  sessions.push({request:async(path,{method,headers,body})=>{
   const response=await context.request.fetch(origin+path,{method,headers:{...headers,Origin:origin,...(body===undefined?{}:{"Content-Type":"application/json"})},...(body===undefined?{}:{data:body}),timeout:45000,maxRedirects:0,maxRetries:0});
   try{
    const type=response.headers()["content-type"]??"";
    const sse=type.includes("text/event-stream");
    return {status:response.status(),body:sse?stageStreamPayload(await response.text()):type.includes("application/json")?await response.json():null,transport:sse?"sse":"json",buildCommit:response.headers()["x-nexus-build-commit"]};
   }finally{await response.dispose();}
  }});
 }
 const [a,b]=sessions;
 const preflight=async()=>{
  const statuses=await Promise.all([a,b].map(s=>s.request("/api/status",{method:"GET",headers:{}})));
  const builds=await Promise.all([a,b].map(s=>s.request("/manifest.webmanifest",{method:"GET",headers:{}})));
  return stageAccount(statuses[0],config.a)&&stageAccount(statuses[1],config.b)&&(!config.freeProvider||statuses.every(r=>r.body?.configured===true&&r.body?.provider==="OPENROUTER"))&&builds.every(r=>r.status===200&&r.buildCommit===config.commit);
 };
 if(!await preflight())throw Error("Staging identity, Free entitlements, disabled payments or exact build could not be verified.");
 report.checks.push({name:"distinct_real_free_sessions",passed:true});
 if(!config.providerOnly){
  const snapshots=await hostedSnapshotAcceptance({a,b,expectedA:config.a,expectedB:config.b,expectedCommit:config.commit,confirmed:true});
  report.checks.push({name:"memory_canvas_isolation",passed:snapshots.passed,details:snapshots.checks});
  if(!snapshots.passed)throw Error("Snapshot acceptance failed; inspect disposable accounts only.");
 }else report.checks.push({name:"memory_canvas_isolation",status:"not_selected"});
 if(config.freeProvider){
  for(const test of providerCases){
   if(!await preflight())throw Error("Staging preflight changed.");
   const start=performance.now();
   report.chatRequests++;
   const result=await a.request("/api/chat",{method:"POST",headers:{},body:{model:"auto",stream:test.stream===true,messages:[{role:"user",content:test.query}],preferences:{intelligenceMode:"manual",memoryMode:"off",webAccess:test.web,webSearch:test.id==="research",thinkingMode:"fast",responseCache:false,searchCache:false,multiStepResearch:false}}});
   const evidence=providerResult(test,result);
   report.checks.push({name:test.id,elapsedMs:Math.round(performance.now()-start),...evidence});
   // No retries; stop on unknown cost or failed measurement.
   if(!evidence.passed)throw Error("Provider acceptance failed or cost was not verified.");
  }
 }else report.checks.push({name:"real_provider",status:"not_selected"});
 report.checks.push({name:"same_stage_at_finish",passed:await preflight()});
}catch{report.checks.push({name:"stage_stopped",passed:false});console.error("Staging acceptance stopped. No retries. Inspect only disposable accounts if a write occurred.");}
finally{
 terminal?.close();await browser?.close();
 report.passed=report.checks.every(x=>x.passed===true||x.status==="not_selected")&&report.checks.some(x=>x.name==="same_stage_at_finish"&&x.passed===true);
 await mkdir("test-results",{recursive:true});
 await writeFile("test-results/full-system-stage.json",JSON.stringify(report,null,2)+"\n");
 console.log(JSON.stringify(report,null,2));
 if(!report.passed)process.exitCode=1;
}
