import {chromium} from "playwright";
import {createInterface} from "node:readline/promises";
import {hostedSnapshotAcceptance} from "./hosted-snapshot-acceptance-lib.mjs";
const origin="https://nexus-ifn5.onrender.com";
const expectedA=process.env.NEXUS_ACCEPTANCE_ACCOUNT_A,expectedB=process.env.NEXUS_ACCEPTANCE_ACCOUNT_B;
const expectedCommit=process.env.NEXUS_ACCEPTANCE_BUILD_COMMIT;
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
if(!/^[a-f0-9]{40}$/.test(expectedCommit??"")||process.env.NEXUS_ACCEPTANCE_DISPOSABLE_ONLY!=="yes"||!uuid.test(expectedA??"")||!uuid.test(expectedB??"")||expectedA.toLowerCase()===expectedB.toLowerCase()){
 console.error("Exact deployed commit, two distinct disposable non-admin account IDs and explicit confirmation required.");process.exitCode=1;
}else{
 const terminal=createInterface({input:process.stdin,output:process.stdout});
 let browser;
 try{
  browser=await chromium.launch({headless:false});
  const sessions=[];
  for(const label of ["A","B"]){
   const context=await browser.newContext();
   const page=await context.newPage();
   await page.goto(origin+"/login",{waitUntil:"domcontentloaded"});
   await terminal.question("Sign in to disposable test account "+label+" in the browser, then press Enter here. ");
   sessions.push({request:async(path,{method,headers,body})=>{
    const response=await context.request.fetch(origin+path,{method,headers:{...headers,Origin:origin,...(body===undefined?{}:{"Content-Type":"application/json"})},...(body===undefined?{}:{data:body}),timeout:12000,maxRedirects:0,maxRetries:0});
    try{return {status:response.status(),body:await response.json(),buildCommit:response.headers()["x-nexus-build-commit"]};}finally{await response.dispose();}
   }});
  }
  const result=await hostedSnapshotAcceptance({a:sessions[0],b:sessions[1],expectedA,expectedB,expectedCommit,confirmed:true});
  console.log(JSON.stringify(result,null,2));
  if(!result.passed)process.exitCode=1;
 }catch{console.error("Acceptance unavailable. No automatic retry. If any write was attempted, inspect only the disposable test accounts.");process.exitCode=1;}
 finally{terminal.close();await browser?.close();}
}
