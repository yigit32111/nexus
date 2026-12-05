import test from "node:test";
import assert from "node:assert/strict";
import {EventEmitter} from "node:events";
import {renderCacheHost,allowedCacheCommand,parseCacheReply,renderCacheCommand} from "../lib/core/render-cache-redis.ts";
import {distributedResponseCache} from "../lib/core/distributed-response-cache.ts";
import {inspectCoreEnv} from "../scripts/check-env.mjs";
const host="red-abcdefghijklmnopqrst",key="nexus:response:v1:"+"a".repeat(64);
const account="01234567-89ab-cdef-0123-456789abcdef";
const env={NEXUS_RENDER_CACHE_REDIS_URL:"redis://"+host+":6379",NEXUS_RENDER_CACHE_ENCRYPTION_KEY:"b".repeat(64),NEXUS_DISTRIBUTED_CACHE_ENABLED:"true",NEXUS_ALPHA4_CANARY_ACCOUNT_IDS:account};
test("private Render cache configuration is strict and canary-only",()=>{
 assert.equal(renderCacheHost(env),host);
 for(const url of ["redis://localhost:6379","redis://red-abcdefghijklmnopqrst.example.org:6379","https://"+host+":6379","redis://"+host+":6380","redis://"+host+":6379/1"])assert.equal(renderCacheHost({...env,NEXUS_RENDER_CACHE_REDIS_URL:url}),undefined);
 assert.ok(distributedResponseCache(env,account,"a".repeat(64),new AbortController().signal));
 assert.equal(distributedResponseCache(env,"01234567-89ab-cdef-0123-456789abcdee","a".repeat(64),new AbortController().signal),undefined);
 const base={NEXT_PUBLIC_SUPABASE_URL:"https://example.supabase.co",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"fixture"};
 assert.deepEqual(inspectCoreEnv({...base,...env}),[]);
 assert.ok(inspectCoreEnv({...base,...env,NEXUS_RENDER_CACHE_ENCRYPTION_KEY:""}).some(x=>x.includes("32-byte hex")));
 assert.ok(inspectCoreEnv({...base,...env,NEXUS_ALPHA4_CANARY_ACCOUNT_IDS:""}).some(x=>x.includes("allowlist")));
});
test("only bounded cache commands and strict fragmented RESP replies",()=>{
 assert.ok(allowedCacheCommand(["GET",key]));
 assert.ok(allowedCacheCommand(["SET",key,"abc","PX","120000"]));
 for(const args of [["FLUSHALL"],["GET","nexus:chat-rate:v1:"+"a".repeat(64)],["SET",key,"abc","PX","0"],["SET",key,"x".repeat(65537),"PX","120000"]])assert.equal(allowedCacheCommand(args),false);
 assert.deepEqual(parseCacheReply(Buffer.from("$3\r\nab")),{done:false});
 assert.deepEqual(parseCacheReply(Buffer.from("$3\r\nabc\r\n")),{done:true,value:"abc"});
 assert.deepEqual(parseCacheReply(Buffer.from("$-1\r\n")),{done:true,value:null});
 for(const bad of ["$999999\r\n","-ERR failure\r\n","+OK\r\nextra","$3\r\nabcXX"])assert.deepEqual(parseCacheReply(Buffer.from(bad)),{done:true,value:undefined});
});
test("bounded private connection handles fragments, failure and cancellation",async()=>{
 const dial=({host:actual,port})=>{
  assert.equal(actual,host);assert.equal(port,6379);
  const s=new EventEmitter();s.destroy=()=>{};s.write=body=>{assert.match(body,/^\*2\r\n\$3\r\nGET\r\n/);s.emit("data",Buffer.from("$3\r\na"));s.emit("data",Buffer.from("bc\r\n"));};
  queueMicrotask(()=>s.emit("connect"));return s;
 };
 assert.equal(await renderCacheCommand(host,["GET",key],new AbortController().signal,dial),"abc");
 const cancel=new AbortController();cancel.abort();
 assert.equal(await renderCacheCommand(host,["GET",key],cancel.signal,()=>assert.fail()),undefined);
 const failed=()=>{const s=new EventEmitter();s.destroy=()=>{};queueMicrotask(()=>s.emit("error",Error("offline")));return s;};
 assert.equal(await renderCacheCommand(host,["GET",key],new AbortController().signal,failed),undefined);
});

test("highly fragmented replies preserve payload and exact size limit",async()=>{
 const payload="a".repeat(8192);
 const dial=()=>{const s=new EventEmitter();s.destroy=()=>{};s.write=()=>{
  const bytes=Buffer.from("$"+payload.length+"\r\n"+payload+"\r\n");
  for(let i=0;i<bytes.length;i++)s.emit("data",bytes.subarray(i,i+1));
 };queueMicrotask(()=>s.emit("connect"));return s;};
 assert.equal(await renderCacheCommand(host,["GET",key],new AbortController().signal,dial),payload);
});
