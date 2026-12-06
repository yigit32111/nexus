import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {submitTrackedVideo,videoRequestHash} from "../lib/providers/video-job-ledger.ts";
const owner="10000000-0000-4000-8000-000000000001",id="20000000-0000-4000-8000-000000000002";
const models=[{id:"fixture/video",name:"Fixture",durations:[4],ratios:["16:9"],resolutions:["720p"],audio:false,pricingSkus:{}}];
const req={model:"fixture/video",prompt:"A boat",duration:4,aspect_ratio:"16:9",resolution:"720p",generate_audio:false};
function fixture(){
 const seen=new Set(),states=[];let calls=0;
 return {states,calls:()=>calls,ops:{claim:async(o,i)=>{const k=o+i;if(seen.has(k))return false;seen.add(k);return true;},record:async(...a)=>{states.push(a);return true;},unknown:async()=>states.push("unknown")},dispatch:async()=>{calls++;return {id:"fixture-job",status:"pending"};}};
}
test("concurrent identical requests dispatch once, and status is recorded",async()=>{
 const f=fixture();
 const results=await Promise.all(Array.from({length:12},()=>submitTrackedVideo(owner,id,req,models,f.ops,f.dispatch)));
 assert.equal(f.calls(),1);assert.equal(results.filter(x=>x.status==="recorded").length,1);assert.equal(results.filter(x=>x.status==="duplicate").length,11);
 assert.deepEqual(f.states,[[owner,id,"fixture-job","active"]]);
});
test("unknown dispatch result is retained and never retried",async()=>{
 const f=fixture();let n=0;const dispatch=async()=>{n++;throw Error("unknown");};
 assert.equal((await submitTrackedVideo(owner,id,req,models,f.ops,dispatch)).status,"unresolved");
 assert.equal((await submitTrackedVideo(owner,id,req,models,f.ops,dispatch)).status,"duplicate");assert.equal(n,1);assert.deepEqual(f.states,["unknown"]);
});
test("invalid input or ambiguous claim never dispatches",async()=>{
 const f=fixture();
 assert.equal((await submitTrackedVideo(owner,id,{...req,duration:99},models,f.ops,f.dispatch)).status,"invalid");
 assert.equal((await submitTrackedVideo(owner,id,req,models,{...f.ops,claim:async()=>{throw Error("unknown");}},f.dispatch)).status,"unresolved");
 assert.equal(f.calls(),0);
});
test("hash changes with request and SQL restricts job state and access",()=>{
 assert.match(videoRequestHash(req),/^[0-9a-f]{64}$/);assert.notEqual(videoRequestHash(req),videoRequestHash({...req,prompt:"Different"}));
 const sql=readFileSync(new URL("../supabase/manual/nexus_video_job_ledger.sql",import.meta.url),"utf8");
 assert.match(sql,/primary key\(user_id,request_id\)/);assert.match(sql,/on conflict\(user_id,request_id\) do nothing/);assert.match(sql,/enable row level security/);assert.match(sql,/from public,anon,authenticated/);
});
