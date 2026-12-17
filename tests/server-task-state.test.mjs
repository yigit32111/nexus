import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseJobStart,decodeServerTask,expiredJob,jobEnd,expiredWorkStatus,TASK_LEASE_MS,TASK_STAGE_TIMEOUT_MS,TASK_CHECKPOINT_RESERVE_MS,taskStageCanStart,watchTaskCancellation} from "../lib/workspace/server-task-state.ts";
const id="44e0ab20-5e0b-45bb-9553-0b9e0f022b5a",task={id,topic:"Example task",output:"docx",updatedAt:1,steps:[{instruction:"Plan",reply:"Outline",model:"test"},{instruction:"Draft"}]};
test("job start accepts only bounded, incomplete plans and matching job IDs",()=>{
 const start={id,previous:null,mode:"remaining",task};
 assert.ok(parseJobStart(start));assert.equal(parseJobStart({...start,mode:"all"}),null);assert.equal(parseJobStart({...start,id:"another"}),null);
 assert.equal(parseJobStart({...start,task:{...task,steps:[{instruction:""}]}}),null);
 assert.equal(parseJobStart({...start,task:{...task,steps:[{instruction:"Done",reply:"result",model:"m"}]}}),null);
});
test("server snapshot preserves completed stages and expired execution cannot silently resume",()=>{
 const job=decodeServerTask({id,task,status:"running",mode:"single",expires_at:new Date(TASK_LEASE_MS).toISOString()});
 assert.equal(job.task.steps[0].reply,"Outline");assert.equal(expiredJob(job,1),false);assert.equal(expiredJob(job,TASK_LEASE_MS),true);
 assert.equal(expiredJob({...job,status:"cancelled"},TASK_LEASE_MS),false);
 assert.equal(jobEnd(task),"paused");assert.equal(jobEnd({...task,steps:[task.steps[0]]}),"completed");
});
test("job route uses response-independent execution and owner-scoped server writes",()=>{
 const route=readFileSync(new URL("../app/api/work/jobs/route.ts",import.meta.url),"utf8");
 const client=readFileSync(new URL("../components/WorkflowBuilder.tsx",import.meta.url),"utf8");
 const sql=readFileSync(new URL("../docs/database/work-task-jobs.sql",import.meta.url),"utf8");
 assert.match(route,/after\(\(\)=>execute\(uid,job\)\)/);
 assert.match(route,/\.eq\("user_id",uid\)\.eq\("id",job\.id\)\.eq\("status","running"\)/);
 assert.match(route,/if\(await account\(\)!==uid\)/);assert.match(route,/AbortSignal\.timeout\(TASK_STAGE_TIMEOUT_MS\)/);assert.match(route,/ownership\.signal/);assert.match(route,/if\(!taskStageCanStart\(latest\)\)/);
 assert.doesNotMatch(client,/runWorkflow\(/);
 assert.match(client,/fetch\("\/api\/work\/jobs",\{cache:"no-store"/);
 assert.match(sql,/enable row level security/);assert.match(sql,/revoke all on table public\.nexus_work_jobs from public, anon, authenticated/);
});

test("stage admission preserves the full execution and checkpoint budget",()=>{
 const job={id,task,status:"running",mode:"remaining",expires_at:new Date(TASK_LEASE_MS).toISOString()};
 const latestStart=TASK_LEASE_MS-TASK_STAGE_TIMEOUT_MS-TASK_CHECKPOINT_RESERVE_MS;
 assert.equal(taskStageCanStart(job,latestStart),true);
 assert.equal(taskStageCanStart(job,latestStart+1),false);
 assert.equal(taskStageCanStart({...job,status:"cancelled"},0),false);
 assert.equal(taskStageCanStart(job,TASK_LEASE_MS),false);
});
test("ownership loss or unavailable storage requests cancellation without replay",async()=>{
 for(const check of [async()=>false,async()=>{throw Error("db unavailable");}]){
  const watch=watchTaskCancellation(check,1);
  try{
   await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error("cancellation not observed")),1000);
    watch.signal.addEventListener("abort",()=>{clearTimeout(timeout);resolve();},{once:true});
   });
   assert.equal(watch.signal.aborted,true);
  }finally{watch.stop();}
 }
});
test("completed stage stops ownership monitoring and aborts outstanding checks",async()=>{
 let checkSignal;
 let entered;
 const started=new Promise(resolve=>{entered=resolve;});
 const watch=watchTaskCancellation(async signal=>{
  checkSignal=signal;entered();
  return await new Promise(resolve=>signal.addEventListener("abort",()=>resolve(false),{once:true}));
 },1);
 try{
  await started;
  watch.stop();
  assert.equal(checkSignal.aborted,true);
  await Promise.resolve();
  assert.equal(watch.signal.aborted,false);
 }finally{watch.stop();}
});

test("expired tasks distinguish a proven safe checkpoint from uncertain dispatch",()=>{
 assert.equal(expiredWorkStatus("ready",1,task),"paused");
 for(const [phase,cursor] of [["legacy",null],["dispatching",1],["ready",0],["ready",2],[undefined,1]])assert.equal(expiredWorkStatus(phase,cursor,task),"interrupted");
 assert.equal(expiredWorkStatus("ready",1,{...task,steps:[task.steps[0]]}),"interrupted");
});
test("stage claim fences inference and atomic checkpoint advances the cursor",()=>{
 const route=readFileSync(new URL("../app/api/work/jobs/route.ts",import.meta.url),"utf8");
 const claim=route.indexOf('await update({dispatch_phase:"dispatching"},"ready",i,');
 const dispatch=route.indexOf("await chatPost(");
 const commit=route.indexOf('dispatch_phase:"ready",dispatch_cursor:i+1},"dispatching",i)');
 assert.ok(claim>=0&&claim<dispatch&&dispatch<commit);
 assert.match(route,/\.eq\("dispatch_phase",phase\)\.eq\("dispatch_cursor",cursor\)/);
 assert.match(route,/if\(ownedStage!==undefined\)try\{await update\(\{status:"failed"\},"dispatching",ownedStage\)/);
 const sql=readFileSync(new URL("../docs/database/work-task-dispatch-claims.sql",import.meta.url),"utf8");
 assert.match(sql,/default 'legacy'/);
 assert.match(sql,/dispatch_cursor between 0 and 4/);
 assert.doesNotMatch(sql,/grant.*(?:anon|authenticated)/i);
});
