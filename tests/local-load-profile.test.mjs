import test from "node:test";
import assert from "node:assert/strict";
import {loadProfile,loadSummary} from "./local-load-profile.mjs";
test("fixed profiles preserve smoke contract and bounded in-flight requests",()=>{
 for(const [name,count,concurrency] of [["default",176,8],["100",100,16],["1000",1000,32]]){
  const profile=loadProfile(name);
  assert.equal(profile.jobs.length,count);
  assert.equal(profile.concurrency,concurrency);
  assert.ok(profile.jobs.every(job=>job.path.startsWith("/")&&!job.path.startsWith("//")));
  assert.ok(profile.jobs.some(job=>job.path==="/api/chat"&&job.allowed.includes(401)));
 }
 for(const value of ["10000","https://example.invalid","constructor","__proto__"])assert.throws(()=>loadProfile(value));
});
test("load summaries report incomplete runs and percentile data without overstating capacity",()=>{
 const profile=loadProfile("100");
 const complete=loadSummary(profile,Array.from({length:100},(_,i)=>i+1),0,1000);
 assert.deepEqual([complete.p50Ms,complete.p95Ms,complete.p99Ms,complete.maxMs],[50,95,99,100]);
 assert.equal(complete.requestsPerSecond,100);
 assert.equal(complete.passed,true);
 assert.equal(complete.realAccountsTested,false);
 assert.equal(complete.providerTested,false);
 assert.equal(loadSummary(profile,[1,2],1,500).passed,false);
 assert.equal(loadSummary(profile,[],0,0).p99Ms,null);
});
