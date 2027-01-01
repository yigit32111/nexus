import {processHealth} from "./service-health.mjs";
// Operator command, not a release bypass. Read only. Never print response data.
import {productionUrl} from "./supabase-targets.mjs";
import {execFileSync} from "node:child_process";
import {expectedRules,repository} from "./release-evidence.mjs";
import {pathToFileURL} from "node:url";
const checks=rules=>rules.find(r=>r.type==="required_status_checks")?.parameters;
export function protection(rules){
 if(!Array.isArray(rules))return false;
 const actual=checks(rules);
 return expectedRules.every(rule=>rules.some(r=>r.type===rule.type))&&
  rules.some(r=>r.type==="pull_request"&&r.parameters?.required_review_thread_resolution===true)&&
  actual?.strict_required_status_checks_policy===true&&
  checks(expectedRules).required_status_checks.every(c=>actual.required_status_checks?.some(
   r=>r.context===c.context&&r.integration_id===c.integration_id));
}
const isPreview=c=>c?.app?.slug==="supabase"&&c.name==="Supabase Preview";
export function previewStatus(result,expectedUrl){
 if(!result||!Array.isArray(result.check_runs)||result.total_count!==result.check_runs.length)return "UNKNOWN";
 const host=/^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/.exec(expectedUrl);
 const previews=result.check_runs.filter(isPreview);
 if(!host||!previews.length)return "UNKNOWN";
 const expected="https://supabase.com/dashboard/project/"+host[1];
 for(const check of previews){
  let url;
  try{url=new URL(check.details_url);}catch{return "UNKNOWN";}
  if(url.origin!=="https://supabase.com"||url.username||url.password||
     (url.origin+url.pathname!==expected&&!url.href.startsWith(expected+"/")))return "PROJECT_MISMATCH";
 }
 return previews.every(c=>c.status==="completed"&&c.conclusion==="success")?"OK":"NOT_PASSED";
}
// Always bind this repository's operational checks to the production project.
// A local environment variable must never redefine what counts as production.
export function virginiaPreview(result,sha){
 if(!/^[a-f0-9]{40}$/.test(sha))return "UNKNOWN";
 const status=previewStatus(result,productionUrl);
 if(status==="UNKNOWN")return status;
 const rows=result.check_runs.filter(isPreview);
 if(rows.some(c=>c.head_sha!==sha))return "UNKNOWN";
 if(status!=="NOT_PASSED")return status;
 // Distinguish a correctly linked project without per-PR databases from a
 // broken migration. Neither an opt-out nor another skip is a passing test.
 const allSkippedWith=prefix=>rows.every(c=>c.status==="completed"&&c.conclusion==="skipped"&&
    typeof c.output?.summary==="string"&&c.output.summary.startsWith(prefix));
 if(allSkippedWith("Creating a new preview branch per PR is disabled."))return "VIRGINIA_BRANCHING_DISABLED";
 if(allSkippedWith("This git branch is not associated with any Supabase Branch."))return "VIRGINIA_BRANCH_UNLINKED";
 return status;
}
function github(path){
 const output=execFileSync("gh",["api","--hostname","github.com","repos/"+repository+"/"+path],
  {timeout:15000,stdio:["ignore","pipe","ignore"],maxBuffer:4*1024*1024});
 return JSON.parse(output.toString());
}
export async function deployedBuild(sha,request=fetch,observe=()=>{}){
 if(!/^[0-9a-f]{40}$/.test(sha))return false;
 const origin="https://nexus-ifn5.onrender.com";
 const health=await processHealth(origin,request);
 observe(health.elapsedMs);
 if(!health.healthy)return false;
 const options={signal:AbortSignal.timeout(15000),redirect:"error",cache:"no-store"};
 const manifest=await request(origin+"/manifest.webmanifest",options);
 await manifest.body?.cancel();
 return manifest.status===200&&manifest.headers.get("x-nexus-build-commit")===sha;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const previewOnly=process.argv[2]==="--supabase";
 const report=previewOnly?{preview:"UNKNOWN"}:{rules:"UNKNOWN",preview:"UNKNOWN",deployment:"UNKNOWN"};
 let sha;
 if(previewOnly&&process.argv.length>3)sha=process.argv[3];
 else try{sha=github("commits/main").sha;}catch{}
 if(previewOnly&&/^[a-f0-9]{40}$/.test(sha))report.commit=sha;
 if(!previewOnly)try{report.rules=protection(github("rules/branches/main"))?"OK":"INCOMPLETE";}catch{}
 if(/^[0-9a-f]{40}$/.test(sha)){
  try{report.preview=virginiaPreview(github("commits/"+sha+"/check-runs?per_page=100"),sha);}catch{}
  if(!previewOnly)try{report.deployment=await deployedBuild(sha,fetch,ms=>console.error("Health response (ms)",ms))?"OK":"MISMATCH_OR_UNHEALTHY";}catch{}
 }
 console.log(JSON.stringify(report));
 if(previewOnly?report.preview!=="OK":Object.values(report).some(v=>v!=="OK"))process.exitCode=1;
}
