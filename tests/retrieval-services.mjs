// Opt-in integration runner. Only disposable Unix sockets in a private directory.
// No connection strings, deployment credentials or remote services are used.
import assert from "node:assert/strict";
import {randomBytes,randomUUID} from "node:crypto";
import {execFileSync,spawn} from "node:child_process";
import {createRequire} from "node:module";
import {mkdtemp,readFile,rm,stat} from "node:fs/promises";
import {resolve,join} from "node:path";
import {once} from "node:events";
import {setTimeout as sleep} from "node:timers/promises";
import {verifyLegacyPolicies} from "./legacy-migration-fixture.mjs";
import {createMemoryHandlers} from "../lib/workspace/memory-http.ts";
import {recallCloudMemory} from "../lib/workspace/cloud-memory-recall.ts";
import {chatRateDecision} from "../lib/core/distributed-rate-gate.ts";
import {distributedResearchCache} from "../lib/core/distributed-research-cache.ts";
import {FixedWindowRateGate} from "../lib/core/fixed-window-rate-gate.ts";

const prefix=resolve(process.argv[2]??".");
const from=createRequire(join(prefix,"package.json"));
const {Client}=from("pg"),{createClient}=from("redis");
const bin=join(prefix,"node_modules/@embedded-postgres/linux-x64/native/bin");
const redisBin=resolve(process.argv[3]??join(prefix,"python/redislite/bin/redis-server"));
const dir=await mkdtemp(join(prefix,"db-"));
const options={cwd:dir,env:{LC_ALL:"C",HOME:dir},stdio:"pipe",timeout:30000};
const ctl=(...args)=>execFileSync(join(bin,"pg_ctl"),["-D","db","-w","-t","15",...args],options);
const [a,b]=[randomUUID(),randomUUID()];
const signal=new AbortController().signal;

async function postgres(){
 execFileSync(join(bin,"initdb"),["-D","db","-U","fixture","-E","UTF8","--locale=C","--auth-local=trust","--auth-host=reject"],options);
 const clients=[];
 async function connect(){
  const c=new Client({user:"fixture",host:dir,port:5432,database:"postgres",ssl:false,password:"unused",query_timeout:5000});
  await c.connect();
  clients.push(c);
  return c;
 }
 const start=()=>ctl("-l","db.log","-o","-h '' -k "+dir+" -p 5432","start");
 async function stop(){
  await Promise.all(clients.splice(0).map(c=>c.end()));
  ctl("-m","fast","stop");
 }
 start();
 try{
  const db=await connect();
  await db.query("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key)");
  await db.query("insert into auth.users values ($1),($2)",[a,b]);
  await verifyLegacyPolicies(db,a,b);
  await db.query(await readFile(new URL("../supabase/migrations/20261203172424_nexus_70_alpha4_memory_snapshots.sql",import.meta.url),"utf8"));
  assert.equal((await db.query("select relrowsecurity from pg_class where relname='nexus_memory_snapshots'")).rows[0].relrowsecurity,true);
  for(const role of ["anon","authenticated"]){
   await db.query("set role "+role);
   await assert.rejects(db.query("select records from public.nexus_memory_snapshots"),{code:"42501"});
   await assert.rejects(db.query("select public.nexus_memory_snapshot_write($1,0,'[]')",[a]),{code:"42501"});
   await db.query("reset role");
  }
  const session=async id=>{
   const c=await connect();
   await c.query("set role service_role");
   const handlers=createMemoryHandlers({
    verifiedUser:async()=>({id}),isOwner:()=>false,
    env:{NEXUS_DURABLE_MEMORY_ENABLED:"true",NEXUS_DURABLE_MEMORY_ALL_USERS:"true"},
    read:async user=>({data:(await c.query("select revision::float8,records from public.nexus_memory_snapshots where user_id=$1",[user.id])).rows[0]??null,error:null}),
    write:async(user,snapshot)=>({data:(await c.query("select public.nexus_memory_snapshot_write($1,$2,$3)::float8 as revision",[user.id,snapshot.revision,JSON.stringify(snapshot.records)])).rows[0].revision,error:null})
   });
   const headers=account=>({"Content-Type":"application/json","Origin":"https://fixture.invalid","X-Nexus-Memory-Account":account});
   const url="https://fixture.invalid/api/memory";
   return {
    read:(account=id)=>handlers.GET(new Request(url,{headers:headers(account)})),
    write:(revision,text,account=id)=>handlers.POST(new Request(url,{method:"POST",headers:headers(account),body:JSON.stringify({
     revision,records:text?[{id:"item",category:"Proje",text,approved:true,createdAt:1000}]:[]
    })}))
   };
  };
  const [one,two,other]=await Promise.all([session(a),session(a),session(b)]);
  assert.equal((await one.write(0,"Atlas Redis")).status,200);
  assert.equal((await other.write(0,"Orion Python")).status,200);
  assert.equal((await other.read(a)).status,409);
  assert.equal((await other.write(1,"Overwrite",a)).status,409);
  assert.match(recallCloudMemory(await (await one.read()).json(),"Atlas"),/Redis/);
  // Hold the row until both real writers are waiting, then release them together.
  await db.query("begin");
  await db.query("select user_id from public.nexus_memory_snapshots where user_id=$1 for update",[a]);
  const pending=Promise.all([one.write(1,"Atlas 7.3"),two.write(1,"Atlas 7.4")]);
  let waiting=0;
  for(let i=0;i<80&&waiting<2;i++){
   await sleep(15);
   await db.query("select pg_stat_clear_snapshot()");
   waiting=(await db.query("select count(*)::int as n from pg_stat_activity where wait_event_type='Lock' and query like 'select public.nexus_memory_snapshot_write%'")).rows[0].n;
  }
  await db.query("commit");
  const responses=await pending;
  assert.equal(waiting,2);
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
  assert.equal((await one.write(2,null)).status,200);
  await stop();
  start();
  const reopened=await session(a);
  assert.equal((await reopened.write(2,"Stale restore")).status,409);
  assert.deepEqual(await (await reopened.read()).json(),{revision:3,records:[]});
  const secondAccount=await session(b);
  assert.equal((await (await secondAccount.read()).json()).records[0].text,"Orion Python");
  console.log("OK PostgreSQL: session guards, grants, 2 blocked writers, 1 commit, 1 conflict, deletion across restart");
 }finally{await stop();}
}

async function redis(){
 const path=join(dir,"cache.sock");
 const child=spawn(redisBin,["--port","0","--unixsocket",path,"--unixsocketperm","700","--save","","--appendonly","no"],{cwd:dir,stdio:"ignore",env:options.env});
 const exit=once(child,"exit");
 const connections=[];
 async function open(db){
  const client=createClient({socket:{path,reconnectStrategy:false},database:db});
  client.on("error",()=>{});
  await client.connect();connections.push(client);
  return client;
 }
 try{
  for(let i=0;i<100&&!(await stat(path).catch(()=>null));i++)await sleep(20);
  const [cache,rateOne,rateTwo]=await Promise.all([open(0),open(1),open(1)]);
  const env={NEXUS_DISTRIBUTED_RESEARCH_CACHE_ENABLED:"true",NEXUS_CACHE_REDIS_REST_URL:"https://cache-fixture.upstash.io",
   NEXUS_CACHE_REDIS_REST_TOKEN:"fixture",NEXUS_CACHE_ENCRYPTION_KEY:randomBytes(32).toString("hex"),
   NEXUS_DISTRIBUTED_RATE_ENABLED:"true",UPSTASH_REDIS_REST_URL:"https://rate-fixture.upstash.io",UPSTASH_REDIS_REST_TOKEN:"rate-fixture"};
  // Replace only the REST transport. Redis still executes production commands and Lua.
  const transport=client=>async(_url,init)=>Response.json({result:await client.sendCommand(JSON.parse(init.body).map(String))});
  const decisions=(account,client)=>chatRateDecision(account,env,new FixedWindowRateGate(),signal,transport(client));
  const answers=await Promise.all(Array.from({length:50},(_,i)=>decisions(a,i%2?rateOne:rateTwo)));
  assert.equal(answers.filter(x=>x==="allowed").length,35);
  assert.equal(answers.filter(x=>x==="limited").length,15);
  assert.equal(await decisions(b,rateTwo),"allowed");
  const entry=id=>distributedResearchCache(env,id,"Webde atom nedir?",signal,transport(cache));
  const rows=[{url:"https://example.org/atom",title:"Synthetic atom",excerpt:"Fixture evidence"}];
  assert.equal(await entry(a).put(rows),true);
  assert.equal((await entry(a).get())[0].title,rows[0].title);
  assert.equal(await entry(b).get(),undefined);
  // Real, isolated Redis over a Unix socket, with the provider REST hop
  // replaced by the local adapter. Fixed 2:1 hit/miss workload.
  const samples=[];
  let hits=0;
  for(let i=-12;i<150;i++){
   const start=performance.now();
   const result=await entry(i%3===0?b:a).get();
   const elapsed=performance.now()-start;
   if(i<0)continue;
   assert.equal(!!result,i%3!==0);
   if(result)hits++;
   samples.push(elapsed);
  }
  samples.sort((x,y)=>x-y);
  const p=q=>Number(samples[Math.ceil(q*samples.length)-1].toFixed(3));
  console.log(JSON.stringify({service:"redis",n:samples.length,hits,p50:p(.5),p95:p(.95),p99:p(.99)}));
  const [key]=await cache.keys("*");
  const ttl=await cache.pTTL(key);
  assert.ok(ttl>0&&ttl<=120000);
  assert.ok(!key.includes(a)&&!key.includes("atom"));
  assert.ok(!(await cache.get(key)).includes("Fixture evidence"));
  await cache.set(key,"invalid");
  assert.equal(await entry(a).get(),undefined);
  child.kill("SIGTERM");await exit;
  assert.equal(await entry(a).get(),undefined);
  assert.equal(await entry(a).put(rows),false);
  assert.equal(await decisions(b,rateTwo),"unavailable");
  console.log("OK Redis: 35/50 admitted, independent account, encrypted cache TTL, corrupt value and outage");
 }finally{
  for(const c of connections)if(c.isOpen)c.destroy();
  if(child.exitCode===null&&!child.killed)child.kill("SIGTERM");
  await exit;
 }
}
try{
 if(!/^\/[\w/.-]+$/.test(dir)||dir.length>80)throw Error("Use a short private fixture prefix without spaces");
 await postgres();
 await redis();
}finally{await rm(dir,{recursive:true,force:true});}
