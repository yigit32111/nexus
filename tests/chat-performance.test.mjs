import test from "node:test";
import assert from "node:assert/strict";
import {createChatPerformance} from "../lib/chat/performance.ts";
import {chatResourceTiming} from "../lib/chat/http-timing.ts";

test("interleaved chat timings distinguish first byte ready, content, and end of persistence",()=>{
  let now=0;
  const stats=createChatPerformance();
  const a=stats.start(()=>now);
  now=2;a.ready();
  now=3;a.content(" \u200b");
  const b=stats.start(()=>now);
  now=5;b.buffered(new Response(null,{status:204}));
  now=11;a.content("synthetic private text");
  now=15;a.content("more");a.ready();
  now=31;a.finish("success");
  a.finish("error");
  assert.deepEqual(stats.snapshot(),{
    requests:2,errors:0,cancelled:0,errorRate:0,lookups:0,hits:0,cacheHitRate:null,
    responseReadyMs:{count:2,p50:2,p95:2},firstTokenMs:{count:1,p50:11,p95:11},
    totalMs:{count:2,p50:2,p95:31},
  });
});

test("rates exclude cancelled requests and cache bypasses, percentiles exclude absent tokens",()=>{
  const stats=createChatPerformance();
  stats.start().buffered(new Response(null,{status:499}));
  assert.equal(stats.snapshot().errorRate,null);
  const miss=stats.start();
  miss.lookup(false);
  miss.buffered(Response.json({reply:""}),false,true);
  const hit=stats.start();
  hit.lookup(true);
  hit.buffered(Response.json({reply:"test"}));
  stats.start().buffered(Response.json({error:"test"},{status:503}));
  assert.equal(stats.snapshot().errorRate,2/3);
  assert.equal(stats.snapshot().cacheHitRate,.5);
  assert.equal(stats.snapshot().firstTokenMs.count,1);
  assert.equal(stats.snapshot().cancelled,1);
});

test("bounded aggregate evicts old data without storing payloads, including when logging is enabled",t=>{
  const logs=[];
  const previous=process.env.NEXUS_CHAT_PERFORMANCE_LOG;
  t.after(()=>{
    if(previous===undefined)delete process.env.NEXUS_CHAT_PERFORMANCE_LOG;
    else process.env.NEXUS_CHAT_PERFORMANCE_LOG=previous;
  });
  process.env.NEXUS_CHAT_PERFORMANCE_LOG="true";
  t.mock.method(console,"info",(...args)=>logs.push(args));
  const stats=createChatPerformance();
  stats.start().buffered(Response.json({error:"sensitive"},{status:500}));
  for(let i=0;i<256;i++){
    const sample=stats.start(()=>0);
    sample.ready();sample.content("sensitive");sample.finish("success");
  }
  assert.equal(logs.length,1);
  assert.equal(logs[0][1].errors,1);
  assert.doesNotMatch(JSON.stringify(logs),/sensitive/);
  assert.equal(stats.snapshot().requests,256);
  assert.equal(stats.snapshot().errors,0);
  assert.equal(stats.snapshot().firstTokenMs.p95,0);
});

test("browser timing accepts only direct same-origin fetches with ordered Resource Timing boundaries",()=>{
  const origin="https://fixture.invalid";
  const entry={name:origin+"/api/chat",initiatorType:"fetch",startTime:1,responseStart:5,responseEnd:12};
  assert.deepEqual(chatResourceTiming(entry,origin),{name:"nexus.chat",startTime:1,responseStart:5,responseEnd:12});
  assert.equal(chatResourceTiming({...entry,name:entry.name+"/turns"},origin).name,"nexus.turn");
  for(const change of [{name:"https://other.invalid/api/chat"},{name:entry.name+"?id=1"},{name:entry.name+"/turns/123"},
    {initiatorType:"img"},{responseStart:0},{responseStart:15},{startTime:NaN}]){
    assert.equal(chatResourceTiming({...entry,...change},origin),undefined);
  }
});
