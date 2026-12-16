import {spawn} from "node:child_process";
import {readdir} from "node:fs/promises";
import {resolve} from "node:path";
import {setTimeout as sleep} from "node:timers/promises";
import {fixtureEnvironment} from "./full-system-fixture-env.mjs";
const root=resolve(import.meta.dirname,"..");
if(process.env.NEXUS_TEST_FIXTURE_ONLY!=="yes")throw Error("Explicit fixture-only confirmation required");
if((await readdir(root)).some(f=>/^\.env(?:\.|$)/u.test(f)&&f!==".env.example"))throw Error("Use a disposable checkout without .env files");
const env={...fixtureEnvironment(process.env,process.platform),NEXUS_TEST_FIXTURE_ONLY:"yes"};
const base="http://127.0.0.1:3001";
let occupied=false;
// Fixed loopback-only disposable fixture, no credentials, no redirects. nosemgrep: typescript.react.security.react-insecure-request.react-insecure-request
try{const r=await fetch(base+"/login",{redirect:"manual",signal:AbortSignal.timeout(1000)});occupied=true;await r.body?.cancel();}catch{}
if(occupied)throw Error("Fixture port already occupied");
function run(args,timeout){
 return new Promise((resolveRun,reject)=>{
  const child=spawn(process.execPath,args,{cwd:root,env,stdio:"inherit"});
  const timer=setTimeout(()=>{child.kill("SIGKILL");reject(Error("Fixture subprocess timed out"));},timeout);
  child.once("error",error=>{clearTimeout(timer);reject(error);});
  child.once("exit",code=>{clearTimeout(timer);if(code===0)resolveRun();else reject(Error("Fixture subprocess failed"));});
 });
}
for(const generator of ["scripts/generate-app-icons.mjs","scripts/floorplan.mjs","scripts/build-code-lab-worker.mjs","scripts/prepare-nexus-intro.mjs"])await run([generator],60000);
await run(["node_modules/next/dist/bin/next","build"],480000);
const server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port","3001"],{cwd:root,env,stdio:"inherit"});
let failed=false;
server.once("error",()=>{failed=true;});
try{
 let ready=false;
 for(let i=0;i<60;i++){
  if(failed||server.exitCode!==null||server.signalCode!==null)break;
  // Fixed loopback-only disposable fixture, no credentials, no redirects. nosemgrep: typescript.react.security.react-insecure-request.react-insecure-request
  try{const res=await fetch(base+"/login",{signal:AbortSignal.timeout(1000),redirect:"manual"});ready=res.ok;await res.body?.cancel();if(ready)break;}catch{}
  await sleep(500);
 }
 if(!ready)throw Error("Fixture server unavailable");
 for(const profile of ["default","100","1000"]){
  if(failed||server.exitCode!==null||server.signalCode!==null)throw Error("Fixture server exited");
  await run(["tests/local-load.mjs",profile],120000);
  await sleep(500);
 }
}finally{
 if(server.exitCode===null&&server.signalCode===null){
  const exited=new Promise(resolve=>server.once("exit",resolve));
  server.kill();
  await Promise.race([exited,sleep(1500)]);
  if(server.exitCode===null&&server.signalCode===null)server.kill("SIGKILL");
 }
}
