import {repository,verifyMerge} from "./release-evidence.mjs";
import {assertProductionTarget} from "./supabase-targets.mjs";
import {pathToFileURL} from "node:url";

const workflows=["NEXUS Release CI","NEXUS Security Audit","NEXUS Credit Engine CI","NEXUS Support CI","NEXUS Benchmark Budget CI"];
export function checkRelease(sha,head,runs){
 if(!/^[a-f0-9]{40}$/.test(sha)||head!==sha)throw Error("Expected the current main commit");
 const blocked=workflows.filter(name=>{
  const latest=runs.filter(r=>r.name===name&&r.head_sha===sha&&r.head_branch==="main"&&r.event==="push")
   .sort((a,b)=>b.run_number-a.run_number)[0];
  return latest?.status!=="completed"||latest.conclusion!=="success";
 });
 if(blocked.length)throw Error("Missing or unsuccessful checks: "+blocked.join(", "));
 return sha;
}

export async function verifyMain(sha,request=fetch){
 if(!/^[a-f0-9]{40}$/.test(sha))throw Error("Provide the full release SHA");
 async function api(path){
  const res=await request("https://api.github.com/repos/"+repository+"/"+path,{
   headers:{Accept:"application/vnd.github+json","User-Agent":"Nexus-Release-Check"},
   signal:AbortSignal.timeout(15000),redirect:"error"
  });
  if(!res.ok)throw Error("GitHub release check unavailable: "+res.status);
  return res.json();
 }
 const runs=await api("actions/runs?event=push&branch=main&head_sha="+sha+"&per_page=100");
 if(runs.total_count!==runs.workflow_runs.length)throw Error("Incomplete workflow list");
 await verifyMerge(sha,api);
 return checkRelease(sha,(await api("commits/main")).sha,runs.workflow_runs);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const renderBuild=process.argv[2]==="--render";
 if(!renderBuild||process.env.RENDER==="true"||process.env.RENDER_SERVICE_ID){
  if(renderBuild)assertProductionTarget(process.env);
  const sha=renderBuild?process.env.RENDER_GIT_COMMIT:process.argv[2];
  console.log("Verified",await verifyMain(sha));
 }
}
