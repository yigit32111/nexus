import test from "node:test";
import assert from "node:assert/strict";
import {taskCheckpointKey,validateCheckpoint,readTaskCheckpoints,saveTaskCheckpoint,deleteTaskCheckpoint,TASK_CHECKPOINT_LIMIT} from "../lib/workspace/task-checkpoints.ts";
import {runWorkflow} from "../lib/workspace/agent-engine.ts";
function memory(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}}
const task=(id="task",steps=[{instruction:"Plan"},{instruction:"Draft"}])=>({id,topic:"Example",output:"docx",updatedAt:1000,steps});
test("saved tasks remain scoped to the account and can be reopened and deleted",()=>{
 const s=memory();assert.equal(saveTaskCheckpoint(s,"alice",task()).length,1);assert.deepEqual(readTaskCheckpoints(s,"bob"),[]);
 const stored=readTaskCheckpoints(s,"alice")[0];assert.deepEqual(stored,task());
 assert.deepEqual(deleteTaskCheckpoint(s,"alice",stored.id,stored.updatedAt),[]);
 assert.throws(()=>taskCheckpointKey("../other"));
});
test("only contiguous completed stages with real bounded answers restore",()=>{
 const good=task("t",[{instruction:"Plan",reply:"Outline",model:"model"},{instruction:"Draft"}]);assert.deepEqual(validateCheckpoint(good),good);
 for(const steps of [[{instruction:"A"},{instruction:"B",reply:"out",model:"m"}],[{instruction:"A",reply:"x"}],[{instruction:"A",model:"m"}],[{instruction:"A",reply:"x".repeat(12001),model:"m"}],[],Array(5).fill({instruction:"A"})])assert.equal(validateCheckpoint(task("t",steps)),null);
 assert.equal(validateCheckpoint({...good,output:"exe"}),null);
});
test("stale versions cannot overwrite or delete newer saved tasks; no silent eviction",()=>{
 const s=memory();saveTaskCheckpoint(s,"a",task());const updated=saveTaskCheckpoint(s,"a",{...task(),topic:"Updated"},1000)[0];assert.equal(updated.updatedAt,1001);
 assert.throws(()=>saveTaskCheckpoint(s,"a",task(),1000),/conflict/);assert.throws(()=>deleteTaskCheckpoint(s,"a","task",1000),/conflict/);
 for(let i=1;i<TASK_CHECKPOINT_LIMIT;i++)saveTaskCheckpoint(s,"a",task("t"+i));
 assert.throws(()=>saveTaskCheckpoint(s,"a",task("extra")),/limit/);assert.equal(readTaskCheckpoints(s,"a").length,TASK_CHECKPOINT_LIMIT);
});
test("corrupt and denied storage is reported rather than overwritten",()=>{
 const s=memory();s.setItem(taskCheckpointKey("a"),'{"version":2,"tasks":[]}');assert.throws(()=>readTaskCheckpoints(s,"a"));assert.throws(()=>saveTaskCheckpoint(s,"a",task()));assert.equal(s.getItem(taskCheckpointKey("a")),'{"version":2,"tasks":[]}');
 const denied={getItem:()=>null,setItem:()=>{throw Error("quota")}};assert.throws(()=>saveTaskCheckpoint(denied,"a",task()),/quota/);
});
test("resume invokes only unfinished stages and retains previously completed output",async()=>{
 const s=memory(),initial=task("t",[{instruction:"Plan",reply:"Outline",model:"first"},{instruction:"Draft"},{instruction:"Review"}]);saveTaskCheckpoint(s,"a",initial);
 let saved=readTaskCheckpoints(s,"a")[0],calls=0;
 await runWorkflow({topic:saved.topic,steps:saved.steps,mode:"single",signal:new AbortController().signal,ask:async prompt=>{calls++;assert.match(prompt,/Outline/);assert.match(prompt,/Draft/);return {reply:"Draft result",model:"second"}},onStage:(index,answer)=>{assert.equal(index,1);const steps=saved.steps.map((x,i)=>i===index?{...x,...answer}:x);saved=saveTaskCheckpoint(s,"a",{...saved,steps},saved.updatedAt)[0]}});
 assert.equal(calls,1);assert.equal(readTaskCheckpoints(s,"a")[0].steps[0].reply,"Outline");assert.equal(saved.steps[1].reply,"Draft result");assert.equal(saved.steps[2].reply,undefined);
});
