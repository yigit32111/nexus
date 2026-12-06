import {randomUUID,randomBytes} from "node:crypto";
export const dedicatedStageRef="hscpivhzzpmrgiexzkcx";
export function stagingAccountInput(source){
 if(source.NEXUS_TEST_PROVISION_ACCOUNTS!=="yes"||source.NEXUS_TEST_ISOLATED_ONLY!=="yes"||source.NEXUS_TEST_STAGE_PROJECT_REF!==dedicatedStageRef)throw Error("Dedicated staging account provisioning must be explicitly enabled.");
 if(!/^[a-f0-9]{40}$/.test(source.NEXUS_TEST_BUILD_COMMIT??""))throw Error("Exact candidate commit required.");
 return {a:makeSyntheticAccount(),b:makeSyntheticAccount()};
}
function makeSyntheticAccount(){
 return {email:"nexus-stage-"+randomUUID()+"@example.com",password:randomBytes(32).toString("base64url")+"Aa1!"};
}
export function validSyntheticAccount(value){
 return !!value&&typeof value.email==="string"&&/^nexus-stage-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}@example\.com$/.test(value.email)&&typeof value.password==="string"&&/^[A-Za-z0-9_-]{43}Aa1!$/.test(value.password);
}
export function stageLoginPair(source){
 if(source.NEXUS_TEST_PROVISION_ACCOUNTS!=="yes")return null;
 if(source.NEXUS_TEST_STAGE_PROJECT_REF!==dedicatedStageRef)throw Error("Automatic login is restricted to the dedicated staging project.");
 const a={email:source.NEXUS_TEST_SYNTHETIC_EMAIL_A,password:source.NEXUS_TEST_SYNTHETIC_PASSWORD_A},b={email:source.NEXUS_TEST_SYNTHETIC_EMAIL_B,password:source.NEXUS_TEST_SYNTHETIC_PASSWORD_B};
 if(!validSyntheticAccount(a)||!validSyntheticAccount(b)||a.email===b.email||a.password===b.password)throw Error("Two freshly generated synthetic credentials required.");
 return [a,b];
}
export function safeStageLimits(rows){
 const r=Array.isArray(rows)&&rows.length===1?rows[0]:null;
 return !!r&&r.paid_enabled===false&&r.user_budget_microusd===0&&r.global_budget_microusd===0&&r.user_images===0&&r.global_images===0&&Number.isInteger(r.user_requests)&&r.user_requests>=1&&r.user_requests<=12&&Number.isInteger(r.global_requests)&&r.global_requests>=1&&r.global_requests<=24;
}

/** Noninteractive operation is limited to the explicitly approved main-branch
 * workflow. This is an execution safeguard, not a substitute for environment
 * secret restrictions and repository access controls. */
export function stagingWorkflowApproval(source){
 if(source.NEXUS_TEST_CI_CONFIRMATION===undefined)return false;
 const free=source.NEXUS_TEST_FREE_PROVIDER==="yes";
 if(source.GITHUB_ACTIONS!=="true"||source.GITHUB_EVENT_NAME!=="workflow_dispatch"||source.GITHUB_REF!=="refs/heads/main"||!(/^[a-f0-9]{40}$/.test(source.GITHUB_SHA??""))||source.GITHUB_SHA!==source.NEXUS_TEST_BUILD_COMMIT||source.NEXUS_TEST_ISOLATED_ONLY!=="yes"||source.NEXUS_TEST_PROVISION_ACCOUNTS!=="yes"||source.NEXUS_TEST_STAGE_PROJECT_REF!==dedicatedStageRef||source.NEXUS_TEST_CI_CONFIRMATION!==(free?"ISOLATED_FREE":"ISOLATED_SNAPSHOTS"))throw Error("Invalid staging workflow approval.");
 return true;
}
export function stagingWorkflowMetadata(source){
 if(!stagingWorkflowApproval(source))return {};
 return Object.fromEntries(["GITHUB_ACTIONS","GITHUB_EVENT_NAME","GITHUB_REF","GITHUB_SHA","NEXUS_TEST_CI_CONFIRMATION"].map(key=>[key,source[key]]));
}

const diagnosticPhases=new Set(["workflow_selection","checkout_files","checkout_revision","credential_configuration","limits_request","limits_http","limits_values","manual_confirmation","auth_client","create_account_a","create_account_b","run_acceptance","port_check","build_assets","build_application","start_server","candidate_ready","run_browser_acceptance","complete"]);
const diagnosticCodes=new Set(["missing_publishable","invalid_publishable","missing_secret","invalid_secret","missing_openrouter","invalid_openrouter"]);
/** Only fixed phase/code and numeric HTTP status may appear in reports. */
export function stageDiagnostic(phase,{code,httpStatus}={}){
 return {phase:diagnosticPhases.has(phase)?phase:"unknown",...(diagnosticCodes.has(code)?{code}:{}),...(Number.isInteger(httpStatus)&&httpStatus>=100&&httpStatus<=599?{httpStatus}:{})};
}
export function stageCredentialIssue(source){
 const pub=source.NEXUS_TEST_STAGE_PUBLISHABLE_KEY??"",secret=source.NEXUS_TEST_STAGE_SECRET_KEY??"",key=source.NEXUS_TEST_STAGE_OPENROUTER_KEY??"";
 if(!pub)return "missing_publishable";
 if(!/^sb_publishable_[A-Za-z0-9_-]{12,256}$/.test(pub))return "invalid_publishable";
 if(!secret)return "missing_secret";
 if(!/^sb_secret_[A-Za-z0-9_-]{12,256}$/.test(secret))return "invalid_secret";
 if(source.NEXUS_TEST_FREE_PROVIDER==="yes"){
  if(!key)return "missing_openrouter";
  if(!/^sk-or-v1-[A-Za-z0-9_-]{16,256}$/.test(key))return "invalid_openrouter";
 }
 return null;
}
/** GitHub container checkout may have a different owner. Trust only the
 * exact checked-out directory for these two read-only git commands, never
 * the entire filesystem and never mutate global Git configuration. */
export function stagingGitArgs(workflowApproved,root,args){
 if(!Array.isArray(args)||!(args.length===2&&args[0]==="rev-parse"&&args[1]==="HEAD"||args.length===3&&args[0]==="status"&&args[1]==="--porcelain"&&args[2]==="--untracked-files=no"))throw Error("Unsupported staging git command.");
 if(!workflowApproved)return args;
 if(typeof root!=="string"||!root.startsWith("/")||root.includes("\n")||root.includes("\r")||root==="/")throw Error("Invalid CI checkout directory.");
 return ["-c","safe.directory="+root,...args];
}
