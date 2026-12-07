import {createClient} from "@supabase/supabase-js";
import {randomUUID} from "node:crypto";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {dedicatedStageRef,safeStageLimits,stageCredentialIssue} from "./full-system-stage-accounts-lib.mjs";
const base="https://"+dedicatedStageRef+".supabase.co";
const bucket="nexus-private-videos";
const report={phase:"configuration",bucketPrivate:false,upload:false,downloadMatches:false,publicDenied:false,anonymousDenied:false,cleanup:false,passed:false};
const env=process.env;
const fetcher=(input,init)=>{
 const target=new URL(input instanceof Request?input.url:input);
 if(target.origin!==base)throw Error("stage origin");
 const signals=[AbortSignal.timeout(15000)];
 if(input instanceof Request)signals.push(input.signal);
 if(init?.signal)signals.push(init.signal);
 return fetch(input,{...init,cache:"no-store",redirect:"error",signal:AbortSignal.any(signals)});
};
let store,path,folder,filename,attempted=false;
try{
 if(env.GITHUB_ACTIONS!=="true"||env.GITHUB_REF!=="refs/heads/main"||env.GITHUB_REPOSITORY!=="yigit32111/nexus"||!["push","workflow_dispatch"].includes(env.GITHUB_EVENT_NAME)||env.NEXUS_TEST_STAGE_PROJECT_REF!==dedicatedStageRef||env.NEXUS_TEST_ISOLATED_ONLY!=="yes"||env.NEXUS_TEST_FREE_PROVIDER!=="no"||stageCredentialIssue(env))throw Error("stage configuration");
 const secret=env.NEXUS_TEST_STAGE_SECRET_KEY,pub=env.NEXUS_TEST_STAGE_PUBLISHABLE_KEY;
 report.phase="zero_spend_limits";
 const limits=await fetcher(base+"/rest/v1/nexus_core_limits?select=paid_enabled,user_requests,global_requests,user_images,global_images,user_budget_microusd,global_budget_microusd&id=eq.true",{headers:{apikey:secret}});
 if(!limits.ok||!safeStageLimits(await limits.json()))throw Error("stage limits");
 const bytes=await readFile("test-results/video-storage-fixture.mp4");
 if(bytes.length<12||bytes.length>65536||bytes.subarray(4,8).toString()!=="ftyp")throw Error("fixture");
 const admin=createClient(base,secret,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:fetcher}});
 report.phase="private_bucket";
 const {data:config,error}=await admin.storage.getBucket(bucket);
 if(error||!config||config.public!==false||config.file_size_limit!==50331648||!config.allowed_mime_types?.includes("video/mp4"))throw Error("bucket");
 report.bucketPrivate=true;
 store=admin.storage.from(bucket);
 folder="_diagnostics/"+randomUUID();filename=randomUUID()+".mp4";path=folder+"/"+filename;
 const before=await store.list(folder,{limit:10,search:filename});
 if(before.error||!Array.isArray(before.data)||before.data.length!==0)throw Error("diagnostic collision");
 report.phase="upload";
 attempted=true;
 const uploaded=await store.upload(path,Uint8Array.from(bytes),{contentType:"video/mp4",cacheControl:"0",upsert:false});
 if(uploaded.error||uploaded.data?.path!==path)throw Error("upload");
 report.upload=true;
 report.phase="download";
 const downloaded=await store.download(path);
 report.downloadMatches=!downloaded.error&&!!downloaded.data&&downloaded.data.size===bytes.length&&Buffer.from(await downloaded.data.arrayBuffer()).equals(bytes);
 if(!report.downloadMatches)throw Error("download");
 report.phase="public_access";
 const check=async(kind)=>{
  const response=await fetcher(base+"/storage/v1/object/"+kind+"/"+bucket+"/"+path,{headers:{apikey:pub}});
  const denied=[400,401,403,404].includes(response.status);
  void response.body?.cancel().catch(()=>{});
  return denied;
 };
 report.publicDenied=await check("public");
 report.anonymousDenied=await check("authenticated");
 if(!report.publicDenied||!report.anonymousDenied)throw Error("access");
 report.phase="complete";
}catch{/* Only fixed phase and booleans are reported; never print raw provider errors. */}
finally{
 if(attempted&&store&&path){
  try{
   const removed=await store.remove([path]);
   const remaining=await store.list(folder,{limit:10,search:filename});
   report.cleanup=!removed.error&&!remaining.error&&Array.isArray(remaining.data)&&remaining.data.length===0;
  }catch{/* explicit incomplete cleanup */}
 }
 report.passed=report.phase==="complete"&&report.bucketPrivate&&report.upload&&report.downloadMatches&&report.publicDenied&&report.anonymousDenied&&report.cleanup;
 await mkdir("test-results",{recursive:true});
 await writeFile("test-results/video-storage-acceptance.json",JSON.stringify(report,null,2)+"\n");
 console.log(JSON.stringify(report));
 if(!report.passed)process.exitCode=1;
}
