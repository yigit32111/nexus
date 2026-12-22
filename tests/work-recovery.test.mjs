import test from "node:test";
import assert from "node:assert/strict";
import {planWorkRequest, resumeRequest, workPollDelay, workSnapshot, workVersion} from "../lib/workspace/work-recovery.ts";

const id="44e0ab20-5e0b-45bb-9553-0b9e0f022b5a";
const next="9c322aa0-17ca-4d06-bdef-6df897ab8391";
const other="280d2f5c-b6d8-4da1-ba16-60af56946c64";
const task={id,topic:"Outline",output:"docx",updatedAt:123,steps:[
  {instruction:"Plan",reply:"Saved answer",model:"fixture"},
  {instruction:"Write"},
  {instruction:"Review"},
]};
const job={id,task,status:"paused",mode:"single",expires_at:new Date(1000).toISOString()};

test("resume references a server checkpoint without carrying answers or replacing original instructions",()=>{
 for(const mode of ["single","remaining"]){
  const request=resumeRequest(job,next,mode,false);
  assert.equal(JSON.stringify(request).includes("Saved answer"),false);
  const plan=planWorkRequest(request,job);
  assert.equal(plan.kind,"start");
  assert.deepEqual(plan.start.task,{...task,id:next});
  assert.equal(plan.start.mode,mode);
  assert.equal(plan.start.task.steps.findIndex(s=>s.reply===undefined),1);
  assert.equal(planWorkRequest({...request,task:{...task,id:next}},job).kind,"invalid");
 }
});

test("stale versions, vanished checkpoints and competing continuations cannot replace a newer run",()=>{
 const first=resumeRequest(job,next,"remaining",false);
 const second=resumeRequest(job,other,"single",false);
 const winner=planWorkRequest(first,job);
 const running={...job,...winner.start,status:"running"};
 assert.equal(planWorkRequest(first,running).kind,"existing");
 assert.equal(planWorkRequest(second,running).kind,"conflict");
 assert.equal(planWorkRequest(second,{...running,status:"paused"}).kind,"conflict");
 for(const current of [null,{...job,status:"running"},{...job,status:"completed"},
  {...job,task:{...task,updatedAt:124}},{...job,task:{...task,steps:task.steps.slice(1)}}]){
  assert.equal(planWorkRequest(first,current).kind,"conflict");
 }
});

test("an uncertain or stopped stage requires explicit permission to retry",()=>{
 for(const status of ["failed","cancelled","interrupted"]){
  const current={...job,status};
  const request=resumeRequest(current,next,"single",false);
  for(const confirmRetry of [undefined,false,1,"true"]){
   assert.equal(planWorkRequest({...request,confirmRetry},current).kind,"conflict");
  }
  assert.equal(planWorkRequest({...request,confirmRetry:true},current).kind,"start");
 }
});

test("new plans still require the expected previous job and validated incomplete steps",()=>{
 const start={id:next,previous:null,mode:"remaining",task:{...task,id:next}};
 assert.equal(planWorkRequest(start,null).kind,"start");
 assert.equal(planWorkRequest(start,job).kind,"conflict");
 assert.equal(planWorkRequest({...start,previous:id},job).kind,"start");
 assert.equal(planWorkRequest({...start,action:"unknown"},null).kind,"invalid");
 assert.equal(planWorkRequest({...start,task:{...start.task,steps:[]}},null).kind,"invalid");
});

test("only identical running snapshots omit output, and status and cursor changes invalidate the version",()=>{
 const running={...job,status:"running"};
 const version=workVersion(running);
 assert.deepEqual(workSnapshot(running,version),{unchanged:true});
 for(const current of [null,job,{...running,id:next},{...running,task:{...task,updatedAt:124}},
  {...running,task:{...task,steps:task.steps.slice(1)}}]){
  assert.deepEqual(workSnapshot(current,version),{job:current});
 }
 assert.deepEqual(workSnapshot(job,workVersion(job)),{job});
});

test("polling backs off within bounds and resets on progress",()=>{
 assert.deepEqual([0,1,2,4,5,100].map(n=>workPollDelay(n,0)),[2500,2500,5000,5000,8000,8000]);
 assert.deepEqual([1,2,3,4,5,100].map(n=>workPollDelay(0,n)),[2000,4000,8000,16000,30000,30000]);
 assert.equal(workPollDelay(0,0),2500);
});
