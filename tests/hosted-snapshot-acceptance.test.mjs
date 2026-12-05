import test from "node:test";
import assert from "node:assert/strict";
import {hostedSnapshotAcceptance} from "../scripts/hosted-snapshot-acceptance-lib.mjs";
const a="00000000-0000-4000-8000-000000000001",b="00000000-0000-4000-8000-000000000002";
const commit="a".repeat(40);
function fixture({existing=false,uncertain=false,admin=false,wrongBuild=false}={}){
 const rows=new Map(),writes=[];
 const client=id=>({request:async(path,{method,headers,body})=>{
  if(path==="/manifest.webmanifest")return {status:200,buildCommit:wrongBuild?"b".repeat(40):commit};
  if(path==="/api/status")return {status:200,body:{accountId:id,isAdmin:admin}};
  const memory=path==="/api/memory",field=memory?"records":"doc",empty=memory?[]:null,key=id+path;
  if(headers[memory?"X-Nexus-Memory-Account":"X-Nexus-Canvas-Account"]!==id)return {status:409,body:{error:"account_changed"}};
  const current=rows.get(key)??{revision:existing&&id===b?1:0,[field]:empty};
  if(method==="GET")return {status:200,body:current};
  writes.push(key);
  if(body.revision!==current.revision)return {status:409,body:{error:"revision_conflict"}};
  rows.set(key,{revision:body.revision+1,[field]:body[field]});
  if(uncertain&&body.revision===0)throw Error("lost response");
  return {status:200,body:{revision:body.revision+1}};
 }});
 return {rows,writes,run:()=>hostedSnapshotAcceptance({a:client(a),b:client(b),expectedA:a,expectedB:b,expectedCommit:commit,confirmed:true})};
}
test("hosted acceptance verifies both account scopes and cleans only its own fixtures",async()=>{
 const f=fixture();const report=await f.run();assert.equal(report.passed,true);
 assert.ok(report.checks.some(x=>x.name==="canvas_mismatched_read_denied"&&x.passed));
 assert.ok(report.checks.some(x=>x.name==="canvas_mismatched_write_denied"&&x.passed));
 assert.ok(report.checks.some(x=>x.name==="memory_stale_restore_denied_a"&&x.passed));
 assert.equal(report.commit,commit);
 assert.deepEqual([...f.rows.values()],[{revision:2,records:[]},{revision:2,doc:null}]);
});
test("preflight refuses existing snapshots and admin sessions without writes",async()=>{
 for(const options of [{existing:true},{admin:true}]){const f=fixture(options);assert.equal((await f.run()).passed,false);assert.equal(f.writes.length,0);}
});
test("uncertain write is not retried; matching synthetic record is cleared",async()=>{
 const f=fixture({uncertain:true});const result=await f.run();assert.equal(result.passed,false);
 assert.deepEqual([...f.rows.values()],[{revision:2,records:[]}]);assert.equal(f.writes.length,3);
});

test("wrong deployed commit refuses all writes",async()=>{const f=fixture({wrongBuild:true});assert.equal((await f.run()).passed,false);assert.equal(f.writes.length,0);});
