import test from "node:test";
import assert from "node:assert/strict";
import {buildStudyPlan,planProgress} from "../lib/workspace/study-planner.ts";
test("plan stays within the time budget with breaks and rotates subjects",()=>{
 for(const budget of [15,40,41,45,60,90,180]){
  const sessions=buildStudyPlan(["Math","English","History"],7,budget);
  for(let day=1;day<=7;day++){
   const today=sessions.filter(s=>s.day===day);
   assert.ok(today.length);
   assert.ok(today.reduce((n,s)=>n+s.minutes+s.breakMinutes,0)<=budget);
   assert.ok(today.every(s=>s.minutes>=15&&s.minutes<=40&&s.breakMinutes>=0));
  }
  assert.deepEqual([...new Set(sessions.map(s=>s.subject))],["Math","English","History"]);
  assert.equal(new Set(sessions.map(s=>s.id)).size,sessions.length);
 }
});
test("plan rejects invalid inputs and deduplicates subjects",()=>{
 for(const args of [[[],1,60],[["Math"],0,60],[["Math"],8,60],[["Math"],1,14],[["Math"],1,181],[["Math"],1,30.5]])assert.throws(()=>buildStudyPlan(...args));
 assert.ok(buildStudyPlan([" Math ","Math"],2,30).every(x=>x.subject==="Math"));
});
test("progress counts only existing completed sessions",()=>{
 const plan=buildStudyPlan(["Math"],2,30);
 assert.deepEqual(planProgress(plan,new Set([0,999])),{completed:1,total:2,minutes:30,plannedMinutes:60});
});
