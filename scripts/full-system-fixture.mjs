import {spawn} from "node:child_process";
import {readdir,mkdir,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {setTimeout as sleep} from "node:timers/promises";
import {performance} from "node:perf_hooks";
const root=resolve(import.meta.dirname,"..");
const base="http://127.0.0.1:3001";
const report={mode:"isolated_fixture",providerTested:false,realAccountsTested:false,checks:[]};
const env={};
for(const key of ["PATH","Path","SystemRoot","WINDIR","HOME","USERPROFILE","TMP","TEMP","TMPDIR","PLAYWRIGHT_BROWSERS_PATH","CI"])if(process.env[key])env[key]=process.env[key];
Object.assign(env,{NODE_ENV:"production",NEXT_PUBLIC_SUPABASE_URL:"https://example.supabase.co",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"test-placeholder",NEXT_TELEMETRY_DISABLED:"1",SMOKE_URL:base});
const commit=process.env.NEXUS_TEST_BUILD_COMMIT;
if(commit&&/^[a-f0-9]{40}$/.test(commit)){env.RENDER_GIT_COMMIT=commit;env.EXPECTED_BUILD_COMMIT=commit;}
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
let server;
try{
 // Next automatically loads .env files; refuse rather than risk using real credentials.
 const files=await readdir(root);
 if(files.some(f=>/^\.env(?:\.|$)/u.test(f)&&f!==".env.example"))throw Error("Use a clean disposable checkout without .env files.");
 if(process.env.NEXUS_TEST_FIXTURE_ONLY!=="yes")throw Error("Explicit fixture-only confirmation required.");
 // Do not attach to a running service or another developer's port.
 let occupied=false;
 try{await fetch(base+"/login",{signal:AbortSignal.timeout(1000),redirect:"manual"});occupied=true;}catch{}
 if(occupied)throw Error("Local test port 3001 is already in use.");
 for(const generator of ["scripts/generate-app-icons.mjs","scripts/floorplan.mjs","scripts/build-code-lab-worker.mjs"]){
  if(!(await run([generator])).passed)throw Error("Fixture build preparation failed.");
 }
 const built=await run(["node_modules/next/dist/bin/next","build"],{},480000);
 report.checks.push({name:"production_build",...built});
 if(!built.passed)throw Error("Fixture build failed.");
 server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port","3001"],{cwd:root,env,stdio:"inherit"});
 let serverError=false;
 server.on("error",()=>{serverError=true;});
 let ready=false;
 for(let i=0;i<60;i++){
  if(serverError||server.exitCode!==null)break;
  try{const r=await fetch(base+"/login",{signal:AbortSignal.timeout(1000),redirect:"manual"});if(r.ok){ready=true;await r.body?.cancel();break;}}catch{}
  await sleep(500);
 }
 if(!ready)throw Error("Local fixture server did not start.");
 for(const [name,args,extra] of [
  ["http_routes_and_auth_boundaries",["tests/smoke.mjs"],{}],
  ["desktop_mobile_public_ui",["tests/browser-smoke.mjs"],{}],
  ["authenticated_ui_fixture_chromium",["--experimental-strip-types","tests/browser-workspace.mjs"],{SMOKE_BROWSER:"chromium"}],
  ["authenticated_ui_fixture_webkit",["--experimental-strip-types","tests/browser-workspace.mjs"],{SMOKE_BROWSER:"webkit"}],
  ["bounded_local_load",["tests/local-load.mjs"],{}],
 ]){
  if(server.exitCode!==null||serverError)throw Error("Fixture server stopped.");
  report.checks.push({name,...await run(args,extra)});
 }
}catch(error){console.error(error instanceof Error?error.message:"Fixture setup failed.");report.checks.push({name:"fixture_setup",passed:false});}
finally{
 if(server&&server.exitCode===null){server.kill();await sleep(500);if(server.exitCode===null)server.kill("SIGKILL");}
 report.passed=report.checks.length===6&&report.checks.every(c=>c.passed);
 await mkdir(resolve(root,"test-results"),{recursive:true});
 await writeFile(resolve(root,"test-results/full-system-fixture.json"),JSON.stringify(report,null,2)+"\n");
 console.log(JSON.stringify(report,null,2));
 if(!report.passed)process.exitCode=1;
}
