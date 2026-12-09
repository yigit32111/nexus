import {createClient} from "@supabase/supabase-js";
import {spawn,spawnSync} from "node:child_process";
import {createInterface} from "node:readline/promises";
import {readdir,mkdir,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fixtureEnvironment} from "./full-system-fixture-env.mjs";
import {stageLaunchEnvironment} from "./full-system-stage-launch-env.mjs";
import {dedicatedStageRef,stagingAccountInput,safeStageLimits,stagingWorkflowApproval,stagingWorkflowMetadata,stagingGitArgs,stageDiagnostic,stageCredentialIssue} from "./full-system-stage-accounts-lib.mjs";
const root=resolve(import.meta.dirname,"..");
let terminal,child;
let created=0,phase="workflow_selection",code,httpStatus,passed=false;
try{
 const pair=stagingAccountInput(process.env);
 const workflowApproved=stagingWorkflowApproval(process.env);
 phase="checkout_files";
 const files=await readdir(root);
 if(files.some(f=>/^\.env(?:\.|$)/u.test(f)&&f!==".env.example"))throw Error("Use clean dedicated checkout without .env files.");
 const safe=fixtureEnvironment(process.env,process.platform);
 phase="checkout_revision";
 const git=args=>spawnSync("git",stagingGitArgs(workflowApproved,root,args),{cwd:root,env:safe,encoding:"utf8",timeout:10000});
 const rev=git(["rev-parse","HEAD"]),status=git(["status","--porcelain","--untracked-files=no"]);
 if(rev.status!==0||rev.stdout.trim()!==process.env.NEXUS_TEST_BUILD_COMMIT||status.status!==0||status.stdout.trim())throw Error("Exact clean candidate required.");
 // Validate all server credentials and mode before any Auth mutation. Placeholder IDs
 // are used only for local configuration validation; Auth supplies the real IDs.
 const candidate={...safe,NEXUS_TEST_ISOLATED_ONLY:"yes",NEXUS_TEST_PROVISION_ACCOUNTS:"yes",NEXUS_TEST_STAGE_PROJECT_REF:dedicatedStageRef,NEXUS_TEST_BUILD_COMMIT:rev.stdout.trim(),NEXUS_TEST_ACCOUNT_A:"00000000-0000-4000-8000-000000000001",NEXUS_TEST_ACCOUNT_B:"00000000-0000-4000-8000-000000000002",NEXUS_TEST_SYNTHETIC_EMAIL_A:pair.a.email,NEXUS_TEST_SYNTHETIC_PASSWORD_A:pair.a.password,NEXUS_TEST_SYNTHETIC_EMAIL_B:pair.b.email,NEXUS_TEST_SYNTHETIC_PASSWORD_B:pair.b.password};
 for(const key of ["NEXUS_TEST_STAGE_PUBLISHABLE_KEY","NEXUS_TEST_STAGE_SECRET_KEY","NEXUS_TEST_STAGE_OPENROUTER_KEY","NEXUS_TEST_FREE_PROVIDER","NEXUS_TEST_STAGE_MODE"])if(process.env[key]!==undefined)candidate[key]=process.env[key];
 Object.assign(candidate,stagingWorkflowMetadata(process.env));
 phase="credential_configuration";
 code=stageCredentialIssue(candidate);
 if(code)throw Error("Invalid staging credential configuration.");
 const {app}=stageLaunchEnvironment(candidate,process.platform);
 phase="limits_request";
 const result=await fetch(app.NEXT_PUBLIC_SUPABASE_URL+"/rest/v1/nexus_core_limits?select=paid_enabled,user_requests,global_requests,user_images,global_images,user_budget_microusd,global_budget_microusd&id=eq.true",{headers:{apikey:app.SUPABASE_SECRET_KEY},redirect:"error",signal:AbortSignal.timeout(10000)});
 phase="limits_http";httpStatus=result.status;
 if(!result.ok)throw Error("Staging limits endpoint unavailable.");
 phase="limits_values";
 if(!safeStageLimits(await result.json()))throw Error("Staging quotas or zero-cost configuration not verified.");
 httpStatus=undefined;
 phase="manual_confirmation";
 if(!workflowApproved){
  terminal=createInterface({input:process.stdin,output:process.stdout});
  const answer=await terminal.question("Create exactly two synthetic accounts in nexus-staging, with randomly generated temporary passwords? Type CREATE: ");
  if(answer!=="CREATE")throw Error("Provisioning not confirmed.");
  terminal.close();terminal=null;
 }
 phase="auth_client";
 const admin=createClient(app.NEXT_PUBLIC_SUPABASE_URL,app.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,redirect:"error",signal:init?.signal?AbortSignal.any([init.signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)})}});
 for(const [label,account] of [["A",pair.a],["B",pair.b]]){
  phase=label==="A"?"create_account_a":"create_account_b";
  const {data,error}=await admin.auth.admin.createUser({email:account.email,password:account.password,email_confirm:true});
  if(error||!data?.user?.id||data.user.email!==account.email){httpStatus=error?.status;throw Error("Synthetic account creation failed.");}
  created++;
  candidate["NEXUS_TEST_ACCOUNT_"+label]=data.user.id;
 }
 // No passwords or user IDs printed or persisted. Accounts are retained only in
 // the isolated project; cleanup is manual because related ledgers may retain FKs.
 phase="run_acceptance";
 const ok=await new Promise(done=>{
  child=spawn(process.execPath,["scripts/full-system-stage-launch.mjs"],{cwd:root,env:candidate,stdio:"inherit"});
  child.once("exit",code=>done(code===0));child.once("error",()=>done(false));
 });
 if(!ok)throw Error("Staging test did not pass.");
 phase="complete";passed=true;
}catch{
 console.error("Synthetic staging provisioning stopped: "+JSON.stringify(stageDiagnostic(phase,{code,httpStatus})));
 process.exitCode=1;
}finally{
 terminal?.close();
 if(child&&child.exitCode===null)child.kill();
 const report={passed,...stageDiagnostic(phase,{code,httpStatus}),syntheticAccountsCreated:created,credentialsPersisted:false,accountsRetainedForManualReview:true};
 await mkdir("test-results",{recursive:true});
 await writeFile("test-results/full-system-stage-provision.json",JSON.stringify(report,null,2)+"\n");
 console.log(JSON.stringify(report));
}
