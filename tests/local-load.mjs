import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
const base="http://127.0.0.1:3001";
import {loadProfile,loadSummary} from "./local-load-profile.mjs";
if(process.argv.length>3)throw Error("Only one fixed load profile is accepted");
const profile=loadProfile(process.argv[2]??"default");
if(profile.name!=="default"&&process.env.NEXUS_TEST_FIXTURE_ONLY!=="yes")throw Error("Expanded load requires a disposable fixture environment");
const {jobs,concurrency}=profile;
const durations=[];const seenNonces=new Set();let next=0,failures=0;
const start=performance.now();
await Promise.all(Array.from({length:concurrency},async()=>{while(next<jobs.length&&failures<5){
 const job=jobs[next++],t=performance.now();
 try{
 const res=await fetch(base+job.path,{method:job.method,redirect:"manual",signal:AbortSignal.timeout(10000),...(job.method==="POST"?{headers:{"Content-Type":"application/json"},body:JSON.stringify(job.body||{})}:{})});
 assert.ok(job.allowed.includes(res.status),job.path+" "+res.status);
 if(job.privateResponse){
  assert.match(res.headers.get("cache-control")??"",/\bno-store\b/,job.path);
  assert.equal(res.headers.get("cross-origin-resource-policy"),"same-origin",job.path);
  if(job.disabled)assert.deepEqual(await res.json(),{error:"disabled"},job.path);
  else assert.equal((await res.arrayBuffer()).byteLength,0,job.path);
 }else if(job.path==="/"||job.path==="/login"){
  const policy=res.headers.get("content-security-policy")??"";
  const script=policy.split(";").map(v=>v.trim()).filter(v=>v.startsWith("script-src "));
  assert.equal(script.length,1,job.path);
  const nonce=script[0].match(/'nonce-([A-Za-z0-9+/]{22}==)'/)?.[1];
  assert.ok(nonce,job.path);
  assert.equal(script[0],"script-src 'self' 'nonce-"+nonce+"'",job.path);
  assert.equal(seenNonces.has(nonce),false,"Concurrent nonce reuse");
  seenNonces.add(nonce);
  assert.match(res.headers.get("cache-control")??"",/\bno-store\b/,job.path);
  const html=await res.text();
  if(job.path==="/"){
   // Assert the actual rendered landmark, independent of marketing copy or locale.
   assert.ok(/<main\b[^>]*\bdata-nexus-page="public-welcome"[^>]*>/.test(html),"Concurrent root must serve public landing");
  }
  const inline=[...html.matchAll(/<script\b([^>]*)>/gi)].filter(m=>!/\bsrc\s*=/.test(m[1]));
  assert.ok(inline.length>0,job.path);
  for(const m of inline)assert.ok(m[1].includes('nonce="'+nonce+'"'),job.path+" nonce mismatch");
 }
 else await res.arrayBuffer();
 }catch(error){
  failures++;
  // No bodies, headers, user data or credentials in reports.
  if(failures<=5)console.error("Fixture request failed:",job.method,job.path,error instanceof Error?error.name:"Error");
 }finally{durations.push(performance.now()-t);}
 // Do not continue sending requests after repeated fixture failures.
 if(failures>=5)break;
}}));
const expectedNonces=jobs.filter(job=>job.path==="/"||job.path==="/login").length;
const summary=loadSummary(profile,durations,failures,performance.now()-start);
console.log(JSON.stringify({...summary,expectedNonces,uniqueNonces:seenNonces.size,passed:summary.passed&&seenNonces.size===expectedNonces}));
assert.equal(failures,0,"Local fixture requests failed");
assert.equal(durations.length,jobs.length,"Incomplete load profile");
assert.equal(seenNonces.size,expectedNonces,"Missing unique CSP nonces");
console.log("OK "+expectedNonces+" concurrent public document responses with unique matching CSP nonces");
