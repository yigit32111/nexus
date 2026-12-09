import {chromium} from "playwright";
import {createInterface} from "node:readline/promises";
import {verifyPrivateCsp} from "./hosted-private-csp-acceptance-lib.mjs";
const origin="https://nexus-ifn5.onrender.com";
const expectedCommit=process.env.NEXUS_ACCEPTANCE_BUILD_COMMIT,expectedAccount=process.env.NEXUS_ACCEPTANCE_ACCOUNT_A;
if(process.env.NEXUS_ACCEPTANCE_DISPOSABLE_ONLY!=="yes"||!/^[0-9a-f]{40}$/.test(expectedCommit??"")||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(expectedAccount??"")){
 console.error("Exact live commit, disposable non-admin account ID and confirmation required.");process.exitCode=1;
}else{
 const terminal=createInterface({input:process.stdin,output:process.stdout});
 let browser;
 try{
  browser=await chromium.launch({headless:false});
  const context=await browser.newContext();
  const page=await context.newPage();
  await page.goto(origin+"/login",{waitUntil:"domcontentloaded"});
  await terminal.question("Sign in normally to the designated disposable account and press Enter. ");
  const session={request:async path=>{
   const response=await context.request.get(origin+path,{timeout:12000,maxRedirects:0,maxRetries:0});
   try{
    const status=response.status(),headers=response.headers();
    return {status,headers,...(path==="/api/status"&&status===200?{body:await response.json()}:path==="/dashboard"&&status===200?{html:await response.text()}:{})};
   }finally{await response.dispose();}
  }};
  const report=await verifyPrivateCsp({session,expectedCommit,expectedAccount,confirmed:true});
  console.log(JSON.stringify(report));
  if(!report.passed)process.exitCode=1;
 }catch{console.error("Private CSP acceptance unavailable. No automatic retry.");process.exitCode=1;}
 finally{terminal.close();await browser?.close();}
}
