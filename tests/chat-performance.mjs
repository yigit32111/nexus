// Offline benchmark. Resolve the real routes from cwd so both revisions use this same harness.
import {createServer,request as send} from "node:http";
import {once} from "node:events";
import {setTimeout as sleep} from "node:timers/promises";
import assert from "node:assert/strict";
import {buildChatFixture,usage,request,resetChatFixture} from "./chat-pipeline-fixture.mjs";
import {status,models,resetAccountFixture} from "./account-performance-fixture.mjs";
import {percentiles} from "./performance-samples.mjs";

const extended=process.argv.includes("--extended");
const warmup=extended?20:5,batches=extended?250:25,concurrency=4;
const summarize=rows=>Object.fromEntries(Object.keys(rows[0]).map(key=>[key,percentiles(rows.map(r=>r[key]))]));
async function run(sample){
  const results=[];
  for(let i=0;i<warmup+batches;i++){
    fixture.user={id:"00000000-0000-4000-8000-"+String(i).padStart(12,"0")};
    const batch=await Promise.all(Array.from({length:concurrency},()=>sample()));
    if(i>=warmup)results.push(...batch);
  }
  return summarize(results);
}

const {POST,fixture}=await buildChatFixture();
resetChatFixture(fixture);
const reads=resetAccountFixture({wait:table=>sleep({
  nexus_billing_environment:2,nexus_gift_pro_status:2,nexus_billing_balance:6,nexus_core_limits:4,
}[table])});
const account=await run(async()=>{
  const start=performance.now();
  const read=async fn=>{
    const response=await fn();
    const result=await response.json();
    assert.equal(response.status,200);
    assert.equal(result.plan,"pro");
    assert.ok(result.premiumEnabled||result.models?.[0]?.available);
    return performance.now()-start;
  };
  const [statusMs,modelsMs]=await Promise.all([read(status),read(models)]);
  return {statusMs,modelsMs,pairMs:Math.max(statusMs,modelsMs)};
});
const environmentReads=reads.filter(([name])=>name==="nexus_billing_environment").length/((warmup+batches)*concurrency);

const encode=frame=>new TextEncoder().encode("data: "+JSON.stringify(frame)+"\n\n");
fixture.response=async()=>{
  await sleep(4);
  return new Response(new ReadableStream({async start(controller){
    await sleep(6);
    controller.enqueue(encode({choices:[{delta:{content:"Merhaba"}}]}));
    await sleep(4);
    controller.enqueue(encode({choices:[{delta:{content:"!"},finish_reason:"stop"}],usage}));
    controller.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
    controller.close();
  }}));
};
// Measure the first socket data, first content frame and EOF at a loopback HTTP client.
// Drain to EOF so final persistence contributes to total time.
const server=createServer(async(req,res)=>{
  try {
    const body=[];
    for await(const chunk of req)body.push(chunk);
    const response=await POST(request(JSON.parse(Buffer.concat(body))));
    res.writeHead(response.status,Object.fromEntries(response.headers));
    for await(const chunk of response.body)res.write(chunk);
    res.end();
  }catch(error){res.destroy(error);}
});
server.listen(0,"127.0.0.1");
await once(server,"listening");
try{
  const url="http://127.0.0.1:"+server.address().port+"/api/chat";
  const chat=await run(async()=>{
    const start=performance.now();
    const req=send(url,{method:"POST",headers:{"content-type":"application/json"}});
    let ttfbMs;
    req.once("socket",socket=>socket.prependOnceListener("data",()=>{ttfbMs=performance.now()-start;}));
    const pending=once(req,"response");
    req.end(JSON.stringify({messages:[{role:"user",content:"Merhaba"}],stream:true}));
    const [response]=await pending;
    assert.equal(response.statusCode,200);
    response.setEncoding("utf8");
    let firstTokenMs,text="",pendingData="",done=false;
    for await(const chunk of response){
      const parts=(pendingData+chunk).split("\n\n");
      pendingData=parts.pop();
      for(const part of parts){
        if(part==="data: [DONE]"){done=true;continue;}
        const frame=JSON.parse(part.slice(6));
        if(frame.type==="content"&&frame.text){
          firstTokenMs??=performance.now()-start;
          text+=frame.text;
        }
      }
    }
    const totalMs=performance.now()-start;
    assert.ok(ttfbMs<=firstTokenMs&&firstTokenMs<=totalMs);
    assert.equal(done,true);
    assert.equal(text,"Merhaba!");
    return {ttfbMs,firstTokenMs,totalMs};
  });
  assert.equal(fixture.logs.length,(warmup+batches)*concurrency);
  // Separate deterministic rate checks. Each synthetic account gets a cold
  // lookup, two hits, one bypass and an intentionally rejected malformed POST.
  resetChatFixture(fixture);
  const mix={requests:0,lookups:0,hits:0,errors:0};
  for(let i=0;i<20;i++){
    fixture.user={id:"00000000-0000-4000-8001-"+String(i).padStart(12,"0")};
    for(const kind of ["cold","hit","hit","bypass","invalid"]){
      const res=await POST(request({
        messages:kind==="invalid"?[]:[{role:"user",content:"Atom nedir?"}],
        preferences:{memoryMode:"off",skipResponseCache:kind==="bypass"},
      }));
      mix.requests++;
      assert.equal(res.status,kind==="invalid"?400:200);
      if(!res.ok){mix.errors++;continue;}
      const result=await res.json();
      if(kind!=="bypass")mix.lookups++;
      assert.equal(Boolean(result.usage.cacheHit),kind==="hit");
      if(result.usage.cacheHit)mix.hits++;
    }
  }
  assert.equal(fixture.requests.length,40);
  console.log(JSON.stringify({node:process.version,concurrency,warmup,batches,environmentReads,account,chat,mix}));
}finally{server.close();}
