import {spawn,spawnSync} from "node:child_process";
import {readdir} from "node:fs/promises";
import {resolve} from "node:path";
import {setTimeout as sleep} from "node:timers/promises";
import {stageLaunchEnvironment,stageOrigin} from "./full-system-stage-launch-env.mjs";
import {safeStageLimits,stagingWorkflowApproval,stagingGitArgs,stageDiagnostic} from "./full-system-stage-accounts-lib.mjs";
import {mkdir,writeFile} from "node:fs/promises";
const root=resolve(import.meta.dirname,"..");
let server,task,phase="credential_configuration",httpStatus,passed=false;
function command(args,env,timeout){
 return new Promise(done=>{
  task=spawn(process.execPath,args,{cwd:root,env,stdio:"inherit"});
  const child=task;
  const timer=setTimeout(()=>child.kill("SIGKILL"),timeout);
  const finish=ok=>{clearTimeout(timer);if(task===child)task=null;done(ok);};
  child.once("exit",code=>finish(code===0));child.once("error",()=>finish(false));
 });
}
try{
 const {app,client,config}=stageLaunchEnvironment(process.env,process.platform);
 const workflowApproved=stagingWorkflowApproval(process.env);
 phase="checkout_files";
 const files=await readdir(root);
 if(files.some(f=>/^\.env(?:\.|$)/u.test(f)&&f!==".env.example"))throw Error("Use a clean disposable checkout without .env files.");
 phase="checkout_revision";
 const git=args=>spawnSync("git",stagingGitArgs(workflowApproved,root,args),{cwd:root,env:client,encoding:"utf8",timeout:10000});
 const revision=git(["rev-parse","HEAD"]),status=git(["status","--porcelain","--untracked-files=no"]);
 if(revision.status!==0||revision.stdout.trim()!==config.commit||status.status!==0||status.stdout.trim())throw Error("Use the exact committed, clean candidate checkout.");
 phase="port_check";
 let occupied=false;
 try{const r=await fetch(stageOrigin+"/login",{redirect:"manual",signal:AbortSignal.timeout(1500)});await r.body?.cancel();occupied=true;}catch{}
 if(occupied)throw Error("Staging port 3002 is occupied.");
 // Read-only preflight against the explicitly selected staging project. No schema or data writes.
 phase="limits_request";
 const limits=await fetch(app.NEXT_PUBLIC_SUPABASE_URL+"/rest/v1/nexus_core_limits?select=paid_enabled,user_requests,global_requests,user_images,global_images,user_budget_microusd,global_budget_microusd&id=eq.true",{headers:{apikey:app.SUPABASE_SECRET_KEY},redirect:"error",signal:AbortSignal.timeout(10000)});
 phase="limits_http";httpStatus=limits.status;
 if(!limits.ok)throw Error("Staging limits endpoint unavailable.");
 phase="limits_values";
 if(!safeStageLimits(await limits.json()))throw Error("Staging schema unavailable or zero budgets and strict request caps not verified.");
 httpStatus=undefined;
 phase="build_assets";
 for(const generator of ["scripts/generate-app-icons.mjs","scripts/floorplan.mjs","scripts/build-code-lab-worker.mjs"])if(!await command([generator],app,120000))throw Error("Staging build preparation failed.");
 phase="build_application";
 if(!await command(["node_modules/next/dist/bin/next","build"],app,480000))throw Error("Staging build failed.");
 phase="start_server";
 server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port","3002"],{cwd:root,env:app,stdio:"inherit"});
 let failed=false;server.once("error",()=>{failed=true;});
 phase="candidate_ready";
 let ready=false;
 for(let i=0;i<60;i++){
  if(failed||server.exitCode!==null)break;
  try{
   const r=await fetch(stageOrigin+"/manifest.webmanifest",{redirect:"manual",signal:AbortSignal.timeout(1000)});
   ready=r.ok&&r.headers.get("x-nexus-build-commit")===config.commit;
   await r.body?.cancel();if(ready)break;
  }catch{}
  await sleep(500);
 }
 if(!ready)throw Error("Exact staging build not ready.");
 phase="run_browser_acceptance";
 if(!await command(["scripts/full-system-stage.mjs"],client,900000))throw Error("Staging acceptance did not pass.");
 phase="complete";passed=true;
}catch(error){
 // Print only our fixed errors, never upstream response bodies or credential values.
 console.error("Isolated staging stopped: "+JSON.stringify(stageDiagnostic(phase,{httpStatus})));
 process.exitCode=1;
}finally{
 if(task&&task.exitCode===null)task.kill("SIGKILL");
 if(server&&server.exitCode===null){server.kill();await sleep(500);if(server.exitCode===null)server.kill("SIGKILL");}
 await mkdir("test-results",{recursive:true});
 await writeFile("test-results/full-system-stage-launch.json",JSON.stringify({passed,...stageDiagnostic(phase,{httpStatus})},null,2)+"\n");
}
