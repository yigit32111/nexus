import test from "node:test";
import assert from "node:assert/strict";
import {buildChatFixture,usage,answer,request,resetChatFixture} from "./chat-pipeline-fixture.mjs";

const {POST,fixture,withJobDeadline,chatPerformance}=await buildChatFixture({observe:true});
test.beforeEach(()=>resetChatFixture(fixture));
test("authentication and target validation reject before routing or charging",async()=>{
  const malformed = {messages:[{role:"system",content:"invalid"}]};
  assert.equal((await POST(request(malformed))).status,400);
  assert.equal((await POST(request({projectId:"foreign"}))).status,400);
  fixture.user=null;
  assert.equal((await POST(request(malformed))).status,401);
  assert.deepEqual(fixture.events,[]);
});
test("image handoff has no payload and makes no inference request",async()=>{
  const response=await POST(request({messages:[{role:"user",content:"/çiz ağaç"}],semanticImageRouting:true}));
  assert.equal(response.status,204);
  assert.equal(response.headers.get("X-Nexus-Tool-Intent"),"image");
  assert.equal(response.headers.get("X-Nexus-Tool-Dispatch"),"client_image");
  assert.equal(await response.text(),"");
  assert.deepEqual(fixture.events,[]);
});
test("unverified paid membership and non-zero Auto prices never dispatch",async()=>{
  assert.equal((await POST(request({model:"fixture/paid"}))).status,403);
  assert.deepEqual(fixture.events,[]);
  fixture.price=1;
  assert.equal((await POST(request())).status,429);
  assert.deepEqual(fixture.events,["route"]);
});
test("failed quota, cancellation after reservation and expired in-process deadline prevent dispatch",async()=>{
  fixture.allow=false;
  assert.equal((await POST(request())).status,429);
  fixture.allow=true;
  const controller=new AbortController();
  fixture.onReserve=()=>controller.abort();
  assert.equal((await POST(request({},controller.signal))).status,499);
  fixture.onReserve=null;
  assert.equal((await POST(withJobDeadline(request(),Date.now()-1))).status,499);
  assert.equal(fixture.reservations.length,3);
  assert.equal(fixture.requests.length,0);
  assert.equal(fixture.logs.length,0);
});
test("JSON greeting isolates earlier history, preserves Auto and awaits account-scoped usage",async()=>{
  const res=await POST(request({messages:[{role:"user",content:"previous private text"},{role:"assistant",content:"previous reply"},{role:"user",content:"Merhaba"}]}));
  assert.equal(res.status,200);
  assert.equal(res.headers.get("cache-control"),"no-store");
  const body=await res.json();
  assert.equal(body.reply,answer.content);
  assert.equal(body.reasoning,"");
  assert.equal(body.model,"fixture/free");
  assert.equal(body.completionStatus,"complete");
  assert.deepEqual(body.ragSources,[]);
  assert.deepEqual(body.webSources,[]);
  assert.deepEqual(fixture.events,["route","nexus_reserve_request","provider"]);
  assert.equal(fixture.routes[0].freeOnly,true);
  assert.equal(fixture.requests[0].stream,false);
  assert.doesNotMatch(JSON.stringify(fixture.requests[0].messages),/previous/);
  assert.equal(fixture.reservations[0].p_user,fixture.user.id);
  assert.equal(fixture.logs.length,1);
  assert.equal(fixture.logs[0].user_id,fixture.user.id);
  assert.equal(fixture.logs[0].cost_microusd,0);
  assert.equal(fixture.logs[0].completion_tokens,3);
});
test("SSE retains model, content, status, usage and DONE order, drains persistence before EOF",async()=>{
  fixture.response=()=>new Response('data: '+JSON.stringify({choices:[{delta:answer,finish_reason:"stop"}],usage})+'\n\ndata: [DONE]\n\n');
  const res=await POST(request({stream:true}));
  assert.equal(res.headers.get("content-type"),"text/event-stream; charset=utf-8");
  assert.equal(fixture.requests[0].fastFallback,false);
  assert.equal(res.headers.get("cache-control"),"no-store, no-transform");
  const frames=(await res.text()).trim().split("\n\n");
  assert.equal(frames.pop(),"data: [DONE]");
  const events=frames.map(frame=>JSON.parse(frame.slice(6)));
  assert.deepEqual(events.map(e=>e.type),["response_model","content","completion_status","usage"]);
  assert.equal(events[1].text,answer.content);
  assert.equal(events[2].status,"complete");
  assert.equal(events[3].usage.model,"fixture/free");
  assert.equal(fixture.logs.length,1);
  assert.equal(fixture.logs[0].prompt_tokens,12);
});
test("synthetic paid stream drains after cancellation and settles the same hold exactly once", {timeout:5000}, async()=>{
  fixture.pro=true;
  fixture.price=1;
  const logged = new Promise(resolve=>{fixture.logged=resolve;});
  let provider;
  fixture.response=()=>new Response(new ReadableStream({start(controller){provider=controller;}}));
  const res=await POST(request({stream:true,model:"fixture/paid"}));
  assert.equal(fixture.requests[0].fastFallback,false);
  assert.equal(res.status,200);
  const reader=res.body.getReader();
  assert.match(new TextDecoder().decode((await reader.read()).value),/response_model/);
  await reader.cancel();
  assert.equal(fixture.settlements.length,0);
  const frame={choices:[{delta:answer,finish_reason:"stop"}],usage:{...usage,cost:0.0001}};
  provider.enqueue(new TextEncoder().encode("data: "+JSON.stringify(frame)+"\n\ndata: [DONE]\n\n"));
  provider.close();
  await logged;
  assert.deepEqual(fixture.events,["route","nexus_billing_reserve_tracked","provider"]);
  assert.equal(fixture.routes[0].budget,400000);
  assert.equal(fixture.reservations[0].p_amount,200);
  assert.equal(fixture.logs[0].id,fixture.reservations[0].p_request);
  assert.deepEqual(fixture.settlements,[{p_request:fixture.logs[0].id,p_actual:100}]);
});
test("an ambiguous provider failure leaves the synthetic hold unresolved without redispatch",async()=>{
  fixture.pro=true;
  fixture.price=1;
  fixture.response=()=>new Response(null,{status:503});
  const res=await POST(request({model:"fixture/paid"}));
  assert.equal(res.ok,false);
  assert.deepEqual(fixture.events,["route","nexus_billing_reserve_tracked","provider"]);
  assert.deepEqual(fixture.settlements,[]);
});

test("actual JSON and cached SSE replies stay account-scoped and keep the quota gate",async()=>{
  const before=chatPerformance.snapshot();
  const body={messages:[{role:"user",content:"Atom nedir?"}],preferences:{memoryMode:"off",responseCache:true}};
  const a=fixture.user;
  const b={id:crypto.randomUUID()};
  let label="A-fixture";
  fixture.response=()=>Response.json({choices:[{message:{content:label},finish_reason:"stop"}],usage});
  const ask=async(options=body)=>(await POST(request(options))).json();
  assert.equal((await ask()).reply,"A-fixture");
  fixture.user=b;label="B-fixture";
  assert.equal((await ask()).reply,"B-fixture");
  assert.equal((await ask()).usage.cacheHit,true);
  fixture.user=a;
  const response=await POST(request({...body,stream:true}));
  assert.equal(response.status,200);
  const frames=await response.text();
  assert.match(frames,/A-fixture/);
  assert.match(frames,/"cacheHit":true/);
  assert.doesNotMatch(frames,/B-fixture/);
  assert.equal(fixture.requests.length,2);
  assert.deepEqual(fixture.reservations.map(r=>r.p_user),[a.id,b.id,b.id,a.id]);
  const after=chatPerformance.snapshot();
  assert.equal(after.lookups-before.lookups,4);
  assert.equal(after.hits-before.hits,2);
  fixture.allow=false;
  const denied=await POST(request(body));
  assert.equal(denied.status,429);
  assert.doesNotMatch(await denied.text(),/A-fixture|B-fixture/);
  assert.equal(fixture.requests.length,2);
  fixture.allow=true;
  const count=chatPerformance.snapshot().lookups;
  for(const change of [{skipResponseCache:true},{memoryMode:"hybrid"},{systemPrompt:"Synthetic instruction"}]){
    const reply=await ask({...body,preferences:{...body.preferences,...change}});
    assert.equal(reply.usage.cacheHit,undefined);
  }
  assert.equal(chatPerformance.snapshot().lookups,count);
  assert.equal(fixture.requests.length,5);
  assert.doesNotMatch(JSON.stringify(chatPerformance.snapshot()),/fixture|Atom/);
});

test("HTTP 200 with an interrupted provider stream is one error and no reasoning token",async()=>{
  const before=chatPerformance.snapshot();
  fixture.response=()=>new Response('data: {"choices":[{"delta":{"reasoning":"private"}}]}\n\n');
  const response=await POST(request({stream:true}));
  assert.equal(response.status,200);
  assert.match(await response.text(),/"status":"interrupted"/);
  const after=chatPerformance.snapshot();
  assert.equal(after.requests,before.requests+1);
  assert.equal(after.errors,before.errors+1);
  assert.equal(after.firstTokenMs.count,before.firstTokenMs.count);
  assert.equal(after.responseReadyMs.count,before.responseReadyMs.count+1);
});

test("a client releasing DONE before persistence finishes does not cancel the observed response",async()=>{
  const before=chatPerformance.snapshot();
  const logged=Promise.withResolvers();
  fixture.logged=logged.resolve;
  fixture.response=()=>new Response('data: '+JSON.stringify({choices:[{delta:answer,finish_reason:"stop"}],usage})+'\n\ndata: [DONE]\n\n');
  const res=await POST(request({stream:true}));
  const reader=res.body.getReader();
  let data="";
  while(!data.includes("[DONE]")){
    const part=await reader.read();
    assert.equal(part.done,false);
    data+=new TextDecoder().decode(part.value);
  }
  assert.equal(chatPerformance.snapshot().requests,before.requests);
  await reader.cancel();
  await logged.promise;
  await new Promise(resolve=>setImmediate(resolve));
  const after=chatPerformance.snapshot();
  assert.equal(after.requests,before.requests+1);
  assert.equal(after.firstTokenMs.count,before.firstTokenMs.count+1);
  assert.equal(after.cancelled,before.cancelled);
});

test("a changed account stops direct requests before routing, billing or provider calls",async()=>{
 for(const source of ["header","preferences"]){
  const req=request(source==="preferences"?{preferences:{cloudMemoryAccountId:"stale"}}:{});
  if(source==="header")req.headers.set("X-Nexus-Chat-Account","stale");
  const response=await POST(req);
  assert.equal(response.status,409);
  assert.equal((await response.json()).code,"account_changed");
 }
 assert.deepEqual(fixture.events,[]);
});
test("Auto requires a complete zero price ceiling even when the router quotes no reservation",async()=>{
 for(const maxPrice of [{},{image:0,prompt:0,completion:0,request:1},{image:0,prompt:0,completion:0,request:0,other:2}]){
  fixture.maxPrice=maxPrice;
  const response=await POST(request());
  assert.equal(response.status,429);
 }
 assert.deepEqual(fixture.events,["route","route","route"]);
 assert.equal(fixture.reservations.length,0);
 assert.equal(fixture.requests.length,0);
});
test("stale, revoked or unreadable legacy memory never reaches the provider, but verified records still do",async()=>{
 const note="Tenis maçlarımı Kuzeyparkta yaparım.";
 const record={text:note,id:"example",category:"Tercih",approved:true,createdAt:1};
 const user_id=fixture.user.id;
 const data={user_id,prefs:{memoryMode:"hybrid",memoryItems:[record]}};
 const body={messages:[{role:"user",content:"Tenis sporuyla ilgili kayıtlı tercihim nedir?"}],memory:"• [Tercih] "+note,preferences:{memoryMode:"hybrid",cloudMemoryAccountId:user_id}};
 for(const [result,allowed] of [[{data},true],[{data:{...data,user_id:"other"}},false],[{data:{user_id,prefs:{memoryMode:"hybrid",memoryItems:[]}}},false],[{data:{user_id,prefs:{...data.prefs,memoryMode:"off"}}},false],[{error:{message:"outage"}},false]]){
  fixture.settings=result;
  const response=await POST(request(body));
  assert.equal(response.status,200);
  assert.equal(JSON.stringify(fixture.requests.at(-1).messages).includes("Kuzeyparkta"),allowed);
 }
 assert.ok(fixture.settingsReads.every(([key,id])=>key==="user_id"&&id===user_id));
 assert.equal(fixture.settingsReads.length,5);
 await POST(request({...body,preferences:{memoryMode:"off"}}));
 assert.equal(fixture.settingsReads.length,5);
 assert.doesNotMatch(JSON.stringify(fixture.requests.at(-1).messages),/Kuzeyparkta/);
});

test("short Auto stream retries a header timeout once on a distinct free model",async()=>{
 fixture.backup=true;
 fixture.response=()=>fixture.requests.length===1?new Response(null,{status:504}):
  new Response('data: '+JSON.stringify({choices:[{delta:answer,finish_reason:"stop"}],usage})+'\n\ndata: [DONE]\n\n');
 const res=await POST(request({stream:true}));
 assert.equal(res.status,200);
 await res.text();
 assert.deepEqual(fixture.requests.map(r=>[r.route.model.id,r.fastFallback]),[["fixture/free",true],["fixture/backup",false]]);
 assert.equal(fixture.reservations.length,2);
 assert.equal(fixture.logs.length,1);
});
