import {execFileSync} from "node:child_process";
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
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const sha=process.argv[2];
 if(!/^[a-f0-9]{40}$/.test(sha))throw Error("Provide the full release SHA");
 const api=path=>JSON.parse(execFileSync("gh",["api","repos/yigit32111/nexus/"+path],{encoding:"utf8",maxBuffer:8*1024*1024}));
 const runs=api("actions/runs?event=push&branch=main&head_sha="+sha+"&per_page=100");
 if(runs.total_count!==runs.workflow_runs.length)throw Error("Incomplete workflow list");
 console.log("Verified",checkRelease(sha,api("commits/main").sha,runs.workflow_runs));
}
