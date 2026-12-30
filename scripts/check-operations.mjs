// Operator command, not a release bypass. Read only. Never print response data.
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
const spec=JSON.parse(readFileSync(new URL("../.github/rulesets/main.json",import.meta.url),"utf8"));
const checks=rules=>rules.find(r=>r.type==="required_status_checks")?.parameters;
export function protection(rules){
 if(!Array.isArray(rules))return false;
 const actual=checks(rules);
 return spec.rules.every(rule=>rules.some(r=>r.type===rule.type))&&
  rules.some(r=>r.type==="pull_request"&&r.parameters?.required_review_thread_resolution===true)&&
  actual?.strict_required_status_checks_policy===true&&
  checks(spec.rules).required_status_checks.every(c=>actual.required_status_checks?.some(
   r=>r.context===c.context&&r.integration_id===c.integration_id));
}
export function previewStatus(result,expectedUrl){
 if(!result||result.total_count!==result.check_runs?.length)return "UNKNOWN";
 const host=/^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/.exec(expectedUrl);
 const previews=result.check_runs.filter(c=>c.app?.slug==="supabase"&&c.name==="Supabase Preview");
 if(!host||!previews.length)return "UNKNOWN";
 const expected="https://supabase.com/dashboard/project/"+host[1];
 if(previews.some(c=>c.details_url!==expected&&!c.details_url?.startsWith(expected+"/")))return "PROJECT_MISMATCH";
 return previews.every(c=>c.status==="completed"&&c.conclusion==="success")?"OK":"NOT_PASSED";
}
function github(path){
 const output=execFileSync("gh",["api","--hostname","github.com","repos/yigit32111/nexus/"+path],
  {timeout:15000,stdio:["ignore","pipe","ignore"],maxBuffer:4*1024*1024});
 return JSON.parse(output.toString());
}
export async function deployedBuild(sha,request=fetch){
 if(!/^[0-9a-f]{40}$/.test(sha))return false;
 const options={signal:AbortSignal.timeout(15000),redirect:"error",cache:"no-store"};
 const origin="https://nexus-ifn5.onrender.com";
 const health=await request(origin+"/healthz",options);
 if(health.status!==200||await health.text()!=="ok")return false;
 const manifest=await request(origin+"/manifest.webmanifest",options);
 await manifest.body?.cancel();
 return manifest.status===200&&manifest.headers.get("x-nexus-build-commit")===sha;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report={rules:"UNKNOWN",preview:"UNKNOWN",deployment:"UNKNOWN"};
 let sha;
 try{sha=github("commits/main").sha;}catch{}
 try{report.rules=protection(github("rules/branches/main"))?"OK":"INCOMPLETE";}catch{}
 if(/^[0-9a-f]{40}$/.test(sha)){
  try{report.preview=previewStatus(github("commits/"+sha+"/check-runs?per_page=100"),process.env.NEXT_PUBLIC_SUPABASE_URL);}catch{}
  try{report.deployment=await deployedBuild(sha)?"OK":"MISMATCH_OR_UNHEALTHY";}catch{}
 }
 console.log(JSON.stringify(report));
 if(Object.values(report).some(v=>v!=="OK"))process.exitCode=1;
}
