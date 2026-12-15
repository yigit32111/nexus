import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseJobStart,decodeServerTask,expiredJob,jobEnd,TASK_LEASE_MS} from "../lib/workspace/server-task-state.ts";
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
 assert.match(route,/if\(await account\(\)!==uid\)/);assert.match(route,/AbortSignal\.timeout\(45000\)/);
 assert.doesNotMatch(client,/runWorkflow\(/);
 assert.match(client,/fetch\("\/api\/work\/jobs",\{cache:"no-store"/);
 assert.match(sql,/enable row level security/);assert.match(sql,/revoke all on table public\.nexus_work_jobs from public, anon, authenticated/);
});
