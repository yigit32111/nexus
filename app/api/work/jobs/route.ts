import {hasWorkAccess,workRequired} from "../../../../lib/billing/work-access";
import {workReplyFits,withJobDeadline} from "../../../../lib/chat/job-limits";
import {after,NextRequest} from "next/server";
import {createClient} from "../../../../utils/supabase/server";
import {createAdminClient} from "../../../../utils/supabase/admin";
import {accountJson} from "../../../../lib/core/account-http";
import {readJsonLimited} from "../../../../lib/core/request-guard";
import {workflowPrompt} from "../../../../lib/workspace/agent-engine";
import {validateCheckpoint} from "../../../../lib/workspace/task-checkpoints";
import {planWorkRequest,workSnapshot} from "../../../../lib/workspace/work-recovery";
import {decodeServerTask,expiredJob,jobEnd,validJobId,TASK_LEASE_MS,TASK_STAGE_TIMEOUT_MS,TASK_CHECKPOINT_RESERVE_MS,expiredWorkStatus,taskStageCanStart,watchTaskCancellation,type ServerTask} from "../../../../lib/workspace/server-task-state";
import {POST as chatPost} from "../../chat/route";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=250;
const columns="id,task,status,expires_at,mode,dispatch_phase,dispatch_cursor";
async function account(){const db=await createClient();const {data:{user},error}=await db.auth.getUser();return error||!user?null:user.id;}
async function current(uid:string){
 const db=createAdminClient();
 const {data,error}=await db.from("nexus_work_jobs").select(columns).eq("user_id",uid).abortSignal(AbortSignal.timeout(5000)).maybeSingle();
 if(error)throw Error("jobs-unavailable");
 if(!data)return null;
 const job=decodeServerTask(data);if(!job)throw Error("invalid-job");
 if(expiredJob(job)){
  const result=await db.from("nexus_work_jobs").update({status:expiredWorkStatus(data.dispatch_phase,data.dispatch_cursor,job.task)}).eq("user_id",uid).eq("id",job.id).eq("status","running").eq("dispatch_phase",data.dispatch_phase).eq("expires_at",job.expires_at).lt("expires_at",new Date().toISOString()).select(columns).abortSignal(AbortSignal.timeout(5000)).maybeSingle();
  if(result.error)throw Error("jobs-unavailable");
  if(result.data)return decodeServerTask(result.data);
  const latest=await db.from("nexus_work_jobs").select(columns).eq("user_id",uid).abortSignal(AbortSignal.timeout(5000)).maybeSingle();
  if(latest.error)throw Error("jobs-unavailable");
  return latest.data?decodeServerTask(latest.data):null;
 }
 return job;
}
async function execute(uid:string,job:ServerTask){
 const db=createAdminClient();
 let task=job.task;
 let ownedStage:number|undefined;
 // A durable compare-and-set fence: only the process that wins this stage
 // may call the model or publish the matching checkpoint.
 const update=async(values:object,phase:"ready"|"dispatching",cursor:number,minRemaining=0)=>{
  const {data,error}=await db.from("nexus_work_jobs").update(values).eq("user_id",uid).eq("id",job.id).eq("status","running").eq("dispatch_phase",phase).eq("dispatch_cursor",cursor).eq("expires_at",job.expires_at).gt("expires_at",new Date(Date.now()+minRemaining).toISOString()).select("id").abortSignal(AbortSignal.timeout(8000)).maybeSingle();
  if(error)throw Error("checkpoint-write");return !!data;
 };
 try{
  for(let i=task.steps.findIndex(s=>s.reply===undefined);i>=0&&i<task.steps.length;i++){
   const latest=await current(uid);if(!latest||latest.id!==job.id||Date.parse(latest.expires_at)!==Date.parse(job.expires_at)||latest.status!=="running")return;
   if(await account()!==uid){
    await update({status:"paused"},"ready",i);
    return;
   }
   // Never dispatch a full stage when its execution and checkpoint cannot fit inside the lease.
   if(!taskStageCanStart(latest)){
    await update({status:"paused",task},"ready",i);
    return;
   }
   const content="Bu aşamanın yanıtını 12.000 karakteri aşmadan tamamla.\n"+workflowPrompt(task.topic,task.steps,i);
   if(!await update({dispatch_phase:"dispatching"},"ready",i,TASK_STAGE_TIMEOUT_MS+TASK_CHECKPOINT_RESERVE_MS))return;
   ownedStage=i;
   // Reuse the authenticated chat pipeline; no provider credentials or cookies are stored.
   // This fresh request has its own deadline, not the browser's disconnect signal.
   const ownership=watchTaskCancellation(async signal=>{
    const {data,error}=await db.from("nexus_work_jobs").select("id").eq("user_id",uid).eq("id",job.id).eq("status","running").eq("dispatch_phase","dispatching").eq("dispatch_cursor",i).eq("expires_at",job.expires_at).gt("expires_at",new Date().toISOString()).abortSignal(AbortSignal.any([signal,AbortSignal.timeout(5000)])).maybeSingle();
    if(error)throw Error("ownership-check");
    return !!data;
   });
   const {response,result}=await (async()=>{
    try{
     const deadline=Date.now()+TASK_STAGE_TIMEOUT_MS;
     const response=await chatPost(withJobDeadline(new NextRequest("http://localhost/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},signal:AbortSignal.any([ownership.signal,AbortSignal.timeout(TASK_STAGE_TIMEOUT_MS)]),body:JSON.stringify({comparison:true,stream:false,model:"auto",preferences:{memoryMode:"off",historyRecall:false,webAccess:false,webSearch:false,skipResponseCache:true,workspaceArea:"work"},messages:[{role:"user",content}]})}),deadline));
     const result=await response.json();
     if(ownership.signal.aborted)throw Error("ownership-lost");
     return {response,result};
    }finally{ownership.stop();}
   })();
   if(!response.ok||result.completionNotice||typeof result.reply!=="string"||!result.reply.trim()||typeof result.model!=="string"||!result.model.trim())throw Error("stage-failed");
   if(!workReplyFits(result.reply)){
    await update({status:"interrupted"},"dispatching",i);
    return;
   }
   const next=validateCheckpoint({...task,updatedAt:Date.now(),steps:task.steps.map((s,j)=>j===i?{...s,reply:result.reply,model:result.model.slice(0,180)}:s)});
   if(!next)throw Error("stage-invalid");
   task=next;const done=job.mode==="single"||i===task.steps.length-1;
   if(!await update({task,status:done?jobEnd(task):"running",dispatch_phase:"ready",dispatch_cursor:i+1},"dispatching",i))return;
   ownedStage=undefined;
   if(done)return;
  }
 }catch{
  // Never replay an uncertain provider request automatically (it may have consumed quota).
  // No claim means no ownership: an ambiguous claim response or a duplicate
  // callback must not overwrite another worker's checkpoint.
  if(ownedStage!==undefined)try{await update({status:"failed"},"dispatching",ownedStage);}catch{console.error("NEXUS WORK CHECKPOINT FAILED");}
 }
}
function changedAccount(req:NextRequest,uid:string){
 const expected=req.headers.get("X-Nexus-Account");
 return expected!==null && expected!==uid;
}
export async function GET(req:NextRequest){
 try{
  const uid=await account();if(!uid)return accountJson({error:"Giriş gerekli."},401);
  if(!await hasWorkAccess(uid))return workRequired();
  if(changedAccount(req,uid))return accountJson({error:"Oturum değişti."},409);
  return accountJson(workSnapshot(await current(uid),req.headers.get("X-Nexus-Work-Version")));
 }catch{return accountJson({error:"Görev deposu kullanılamıyor."},503);}
}
export async function POST(req:NextRequest){
 try{
  const uid=await account();if(!uid)return accountJson({error:"Giriş gerekli."},401);
  if(!await hasWorkAccess(uid))return workRequired();
  if(changedAccount(req,uid))return accountJson({error:"Oturum değişti."},409);
  const parsed=await readJsonLimited(req,240000);if(!parsed.ok)return accountJson({error:parsed.error},parsed.status);
  const db=createAdminClient();const existing=await current(uid);
  if(parsed.value.action==="cancel"){
   if(!validJobId(parsed.value.id)||!existing||existing.id!==parsed.value.id)return accountJson({error:"Görev değişti."},409);
   if(existing.status==="running"){
    const {error}=await db.from("nexus_work_jobs").update({status:"cancelled"}).eq("user_id",uid).eq("id",existing.id).eq("status","running").eq("expires_at",existing.expires_at).abortSignal(AbortSignal.timeout(8000));
    if(error)throw Error("cancel-failed");
   }
   return accountJson({job:await current(uid)});
  }
  const plan=planWorkRequest(parsed.value,existing);
  if(plan.kind==="invalid")return accountJson({error:"Geçersiz görev."},400);
  if(plan.kind==="existing")return accountJson({job:plan.job});
  if(plan.kind==="conflict")return accountJson({error:"Görev değişti. Güncel kaydı kontrol et.",job:existing},409);
  const {start}=plan;
  const job:ServerTask={id:start.id,task:{...start.task,updatedAt:Date.now()},status:"running",mode:start.mode,expires_at:new Date(Date.now()+TASK_LEASE_MS).toISOString()};
  const stored={...job,dispatch_phase:"ready",dispatch_cursor:job.task.steps.findIndex(s=>s.reply===undefined)};
  const write=existing?await db.from("nexus_work_jobs").update(stored).eq("user_id",uid).eq("id",existing.id).eq("status",existing.status).eq("expires_at",existing.expires_at).select("id").abortSignal(AbortSignal.timeout(8000)).maybeSingle():await db.from("nexus_work_jobs").insert({...stored,user_id:uid}).select("id").abortSignal(AbortSignal.timeout(8000)).maybeSingle();
  if(write.error||!write.data)return accountJson({error:"Görev zaten değişti veya başlatılamadı.",job:await current(uid)},409);
  after(()=>execute(uid,job));
  return accountJson({job},202);
 }catch{return accountJson({error:"Görev başlatılamadı. Görev deposu kullanılamıyor."},503);}
}
