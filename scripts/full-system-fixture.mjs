import {spawn} from "node:child_process";
import {readdir,mkdir,writeFile,readFile,rename,rm,mkdtemp} from "node:fs/promises";
import {resolve} from "node:path";
import {setTimeout as sleep} from "node:timers/promises";
import {performance} from "node:perf_hooks";
import {fixtureEnvironment} from "./full-system-fixture-env.mjs";
const root=resolve(import.meta.dirname,"..");
const base="http://127.0.0.1:3001";
const report={mode:"isolated_fixture",providerTested:false,realAccountsTested:false,checks:[]};
const env=fixtureEnvironment(process.env,process.platform);
function run(args,extra={},timeout=240000){
 return new Promise(resolveRun=>{
  const start=performance.now();
  const child=spawn(process.execPath,args,{cwd:root,env:{...env,...extra},stdio:"inherit"});
  let finished=false;
  const done=passed=>{if(finished)return;finished=true;clearTimeout(timer);resolveRun({passed,ms:Math.round(performance.now()-start)});};
  const timer=setTimeout(()=>{child.kill("SIGKILL");done(false);},timeout);
  child.on("error",()=>done(false));
  child.on("exit",code=>done(code===0));
 });
}
let server,fixtureBackup,originalPage;
async function stopServer(){
 if(!server)return;
 if(server.exitCode===null&&server.signalCode===null){
  const exited=new Promise(resolve=>server.once("exit",resolve));
  server.kill();
  await Promise.race([exited,sleep(1500)]);
  if(server.exitCode===null&&server.signalCode===null){server.kill("SIGKILL");await exited;}
 }
 server=undefined;
}
async function startServer(){
 server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port","3001"],{cwd:root,env,stdio:"inherit"});
 let serverError=false;
 server.on("error",()=>{serverError=true;});
 for(let i=0;i<60;i++){
  if(serverError||server.exitCode!==null||server.signalCode!==null)break;
  // Fixed loopback-only disposable fixture, no credentials, no redirects. nosemgrep: typescript.react.security.react-insecure-request.react-insecure-request
  try{const r=await fetch(base+"/login",{signal:AbortSignal.timeout(1000),redirect:"manual"});if(r.ok){await r.body?.cancel();return;}}catch{}
  await sleep(500);
 }
 throw Error("Local fixture server did not start.");
}
async function check(name,args,extra={}){
 if(!server||server.exitCode!==null||server.signalCode!==null)throw Error("Fixture server stopped.");
 report.checks.push({name,...await run(args,extra)});
}
try{
 // Next automatically loads .env files; refuse rather than risk using real credentials.
 const files=await readdir(root);
 if(files.some(f=>/^\.env(?:\.|$)/u.test(f)&&f!==".env.example"))throw Error("Use a clean disposable checkout without .env files.");
 if(process.env.NEXUS_TEST_FIXTURE_ONLY!=="yes")throw Error("Explicit fixture-only confirmation required.");
 // Do not attach to a running service or another developer's port.
 let occupied=false;
 // Fixed loopback-only disposable fixture, no credentials, no redirects. nosemgrep: typescript.react.security.react-insecure-request.react-insecure-request
 try{await fetch(base+"/login",{signal:AbortSignal.timeout(1000),redirect:"manual"});occupied=true;}catch{}
 if(occupied)throw Error("Local test port 3001 is already in use.");
 for(const generator of ["scripts/generate-app-icons.mjs","scripts/floorplan.mjs","scripts/build-code-lab-worker.mjs"]){
  if(!(await run([generator])).passed)throw Error("Fixture build preparation failed.");
 }
 const built=await run(["node_modules/next/dist/bin/next","build"],{},480000);
 report.checks.push({name:"production_build",...built});
 if(!built.passed)throw Error("Fixture build failed.");
 await startServer();
 await check("http_routes_and_auth_boundaries",["tests/smoke.mjs"]);
 await check("desktop_mobile_public_ui",["tests/browser-smoke.mjs"]);
 await check("bounded_local_load",["tests/local-load.mjs"]);
 await stopServer();

 // The authenticated root is intentionally request-time rendered in production.
 // Preserve that build and create a separate, disposable static shell solely
 // for the mocked, nonce-protected browser compatibility tests.
 const pagePath=resolve(root,"app/page.tsx");
 originalPage=await readFile(pagePath,"utf8");
 const importLine='import { connection } from "next/server";';
 const boundary='  await connection();';
 if(originalPage.split(importLine).length!==2||originalPage.split(boundary).length!==2)throw Error("Fixture root contract changed");
 const backup=await mkdtemp(resolve(root,".next-fixture-backup-"));
 try{await rename(resolve(root,".next"),resolve(backup,"production-next"));}catch(error){await rm(backup,{recursive:true,force:true});throw error;}
 fixtureBackup=backup;
 try{
  await writeFile(pagePath,originalPage.replace(importLine,"").replace(boundary,""));
  const staticBuild=await run(["node_modules/next/dist/bin/next","build"],{},480000);
  if(!staticBuild.passed)throw Error("Static workspace fixture build failed.");
 }finally{await writeFile(pagePath,originalPage);originalPage=undefined;}
 await readFile(resolve(root,".next/server/app/index.html"));
 await readFile(resolve(root,".next/server/app/workspace.html"));
 await startServer();
 await check("authenticated_ui_fixture_chromium",["--experimental-strip-types","tests/browser-workspace.mjs"],{SMOKE_BROWSER:"chromium"});
 await check("authenticated_ui_fixture_webkit",["--experimental-strip-types","tests/browser-workspace.mjs"],{SMOKE_BROWSER:"webkit"});
}catch(error){console.error(error instanceof Error?error.message:"Fixture setup failed.");report.checks.push({name:"fixture_setup",passed:false});}
finally{
 try{
  await stopServer();
  if(originalPage!==undefined)await writeFile(resolve(root,"app/page.tsx"),originalPage);
  if(fixtureBackup){
   await rm(resolve(root,".next"),{recursive:true,force:true});
   await rename(resolve(fixtureBackup,"production-next"),resolve(root,".next"));
   await rm(fixtureBackup,{recursive:true,force:true});
  }
 }catch{report.checks.push({name:"fixture_cleanup",passed:false});console.error("Fixture cleanup failed; inspect disposable checkout.");}
 report.passed=report.checks.length===6&&report.checks.every(c=>c.passed);
 await mkdir(resolve(root,"test-results"),{recursive:true});
 await writeFile(resolve(root,"test-results/full-system-fixture.json"),JSON.stringify(report,null,2)+"\n");
 console.log(JSON.stringify(report,null,2));
 if(!report.passed)process.exitCode=1;
}
