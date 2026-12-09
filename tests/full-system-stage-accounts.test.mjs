import test from "node:test";
import assert from "node:assert/strict";
import {stagingAccountInput,validSyntheticAccount,stageLoginPair,safeStageLimits,dedicatedStageRef,stagingWorkflowApproval,stagingWorkflowMetadata,stageCredentialIssue,stageDiagnostic,stagingGitArgs} from "../scripts/full-system-stage-accounts-lib.mjs";
import {stageLaunchEnvironment} from "../scripts/full-system-stage-launch-env.mjs";
const base={NEXUS_TEST_ISOLATED_ONLY:"yes",NEXUS_TEST_PROVISION_ACCOUNTS:"yes",NEXUS_TEST_STAGE_PROJECT_REF:dedicatedStageRef,NEXUS_TEST_BUILD_COMMIT:"a".repeat(40)};
test("provisioning only permits explicit dedicated staging",()=>{
 assert.throws(()=>stagingAccountInput({...base,NEXUS_TEST_STAGE_PROJECT_REF:"wjipudmyijqjpfmqztty"}));
 assert.throws(()=>stagingAccountInput({...base,NEXUS_TEST_PROVISION_ACCOUNTS:"no"}));
 assert.throws(()=>stagingAccountInput({...base,NEXUS_TEST_BUILD_COMMIT:"main"}));
 const {a,b}=stagingAccountInput(base);
 assert.equal(validSyntheticAccount(a),true);assert.equal(validSyntheticAccount(b),true);
 assert.notEqual(a.email,b.email);assert.notEqual(a.password,b.password);
 assert.equal(validSyntheticAccount({...a,email:"personal@example.com"}),false);
});
test("synthetic login credentials stay out of the application server environment",()=>{
 const {a,b}=stagingAccountInput(base);
 const source={...base,NEXUS_TEST_ACCOUNT_A:"00000000-0000-4000-8000-000000000001",NEXUS_TEST_ACCOUNT_B:"00000000-0000-4000-8000-000000000002",NEXUS_TEST_STAGE_PUBLISHABLE_KEY:"sb_publishable_fixture_only_12345",NEXUS_TEST_STAGE_SECRET_KEY:"sb_secret_fixture_only_12345",NEXUS_TEST_SYNTHETIC_EMAIL_A:a.email,NEXUS_TEST_SYNTHETIC_PASSWORD_A:a.password,NEXUS_TEST_SYNTHETIC_EMAIL_B:b.email,NEXUS_TEST_SYNTHETIC_PASSWORD_B:b.password};
 const {app,client}=stageLaunchEnvironment(source,"linux");
 assert.deepEqual(stageLoginPair(client),[a,b]);
 assert.equal(Object.hasOwn(app,"NEXUS_TEST_SYNTHETIC_PASSWORD_A"),false);
 assert.equal(Object.hasOwn(client,"SUPABASE_SECRET_KEY"),false);
 assert.throws(()=>stageLoginPair({...source,NEXUS_TEST_SYNTHETIC_EMAIL_A:"personal@example.com"}));
 assert.throws(()=>stageLoginPair({...source,NEXUS_TEST_STAGE_PROJECT_REF:"a".repeat(20)}));
});
test("account provisioning requires zero paid and image budgets and bounded requests",()=>{
 const row={paid_enabled:false,user_budget_microusd:0,global_budget_microusd:0,user_images:0,global_images:0,user_requests:12,global_requests:24};
 assert.equal(safeStageLimits([row]),true);
 for(const patch of [{paid_enabled:true},{user_budget_microusd:1},{global_images:1},{user_requests:13},{global_requests:25}])assert.equal(safeStageLimits([{...row,...patch}]),false);
 assert.equal(safeStageLimits([]),false);
 assert.equal(safeStageLimits([row,row]),false);
});

test("manual workflow approval is tied to main, exact commit and selected cost mode",()=>{
 const approved={...base,GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REF:"refs/heads/main",GITHUB_SHA:base.NEXUS_TEST_BUILD_COMMIT,NEXUS_TEST_CI_CONFIRMATION:"ISOLATED_SNAPSHOTS"};
 assert.equal(stagingWorkflowApproval(base),false);
 assert.equal(stagingWorkflowApproval(approved),true);
 for(const patch of [{GITHUB_EVENT_NAME:"pull_request"},{GITHUB_REF:"refs/heads/other"},{GITHUB_SHA:"b".repeat(40)},{NEXUS_TEST_FREE_PROVIDER:"yes"},{NEXUS_TEST_STAGE_PROJECT_REF:"a".repeat(20)},{NEXUS_TEST_PROVISION_ACCOUNTS:"no"}])assert.throws(()=>stagingWorkflowApproval({...approved,...patch}));
 assert.equal(stagingWorkflowApproval({...approved,NEXUS_TEST_FREE_PROVIDER:"yes",NEXUS_TEST_CI_CONFIRMATION:"ISOLATED_FREE"}),true);
 assert.equal(Object.hasOwn(stagingWorkflowMetadata({...approved,SUPABASE_SECRET_KEY:"dummy"}),"SUPABASE_SECRET_KEY"),false);
});

test("staging diagnostics never include raw errors or key values",()=>{
 assert.deepEqual(stageDiagnostic("limits_http",{httpStatus:401,code:"unexpected secret"}),{phase:"limits_http",httpStatus:401});
 assert.deepEqual(stageDiagnostic("untrusted raw error",{httpStatus:"secret",code:"secret"}),{phase:"unknown"});
 assert.deepEqual(stageDiagnostic("credential_configuration",{code:"invalid_secret"}),{phase:"credential_configuration",code:"invalid_secret"});
 const keys={NEXUS_TEST_STAGE_PUBLISHABLE_KEY:"sb_publishable_fixture_only_12345",NEXUS_TEST_STAGE_SECRET_KEY:"sb_secret_fixture_only_12345"};
 assert.equal(stageCredentialIssue({}),"missing_publishable");
 assert.equal(stageCredentialIssue({...keys,NEXUS_TEST_STAGE_SECRET_KEY:"invalid"}),"invalid_secret");
 assert.equal(stageCredentialIssue({...keys,NEXUS_TEST_FREE_PROVIDER:"yes"}),"missing_openrouter");
 assert.equal(stageCredentialIssue(keys),null);
});
test("workflow git checks trust only the exact checkout and two read-only commands",()=>{
 assert.deepEqual(stagingGitArgs(true,"/__w/nexus/nexus",["rev-parse","HEAD"]),["-c","safe.directory=/__w/nexus/nexus","rev-parse","HEAD"]);
 assert.deepEqual(stagingGitArgs(false,"/local",["status","--porcelain","--untracked-files=no"]),["status","--porcelain","--untracked-files=no"]);
 assert.throws(()=>stagingGitArgs(true,"/",["rev-parse","HEAD"]));
 assert.throws(()=>stagingGitArgs(true,"/__w/nexus/nexus",["config","--global","safe.directory","*"]));
});
