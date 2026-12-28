import test from "node:test";
import assert from "node:assert/strict";
import {checkRelease} from "../scripts/check-release.mjs";

test("release requires all five successful main push checks for the same commit",()=>{
 const sha="a".repeat(40), other="b".repeat(40);
 const runs=["Release CI","Security Audit","Credit Engine CI","Support CI","Benchmark Budget CI"].map(label=>({
  name:"NEXUS "+label,head_sha:sha,head_branch:"main",event:"push",run_number:1,status:"completed",conclusion:"success"
 }));
 assert.equal(checkRelease(sha,sha,runs),sha);
 assert.throws(()=>checkRelease(sha,other,runs));
 for(const run of runs)assert.throws(()=>checkRelease(sha,sha,runs.filter(item=>item!==run)));
 for(const change of [{event:"pull_request"},{head_branch:"other"},{head_sha:other},{status:"in_progress"},{conclusion:"skipped"}]){
  assert.throws(()=>checkRelease(sha,sha,[{...runs[0],...change},...runs.slice(1)]));
 }
 assert.throws(()=>checkRelease(sha,sha,[...runs,{...runs[0],run_number:2,conclusion:"failure"}]));
});
