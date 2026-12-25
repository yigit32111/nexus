import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";

// Exercise the real POST through both transports. Nothing in this bundle can
// use the machine's provider configuration or fetch a remote completion.
const bundle = await build({
  stdin: {resolveDir:process.cwd(), contents:`
    export {POST} from "./app/api/chat/route.ts";
    export {withJobDeadline} from "./lib/chat/job-limits.ts";
    export {fixture} from "chat-fixture";
  `},
  platform:"node", format:"esm", write:false, bundle:true,
  define:{"process.env":JSON.stringify({OPENROUTER_API_KEY:"fixture",NEXUS_PAID_STREAMING_ENABLED:"true"})},
  banner:{js:'const fetch = () => { throw Error("Unexpected network request"); };'},
  plugins:[{name:"chat-fixtures", setup(builder){
    builder.onResolve({filter:/^(chat-fixture|next\/server|server-only|.*\/utils\/supabase\/(admin|server)|.*\/core\/(model-router|persistent-model-health|pdf-text)|.*\/billing\/(server|gift-pro))$/},
      ()=>({path:"fixture",namespace:"fixture"}));
    builder.onResolve({filter:/\/provider-request$/},()=>({path:"provider",namespace:"fixture"}));
    builder.onLoad({filter:/^provider$/,namespace:"fixture"},()=>({resolveDir:process.cwd(),contents:`
      import {fixture} from "chat-fixture";
      export const providerCompletionTimeout = () => 30000;
      export async function requestProviderCompletion(options) {
        fixture.events.push("provider");
        fixture.requests.push(options);
        return fixture.response();
      }
    `}));
    builder.onLoad({filter:/^fixture$/,namespace:"fixture"},()=>({contents:`
      export const fixture = {};
      export const NextResponse = Response;
      export const createClient = () => ({
        auth:{getUser:async()=>({data:{user:fixture.user}})},
        from:()=>{throw Error("Unexpected database read")}
      });
      export const createAdminClient = () => ({
        rpc: (name,args) => {
          if(name==="nexus_core_chat_remaining") return {data:700000};
          if(name==="nexus_billing_settle_tracked") return {
            abortSignal:async()=>{fixture.settlements.push(args);return {error:null};}
          };
          fixture.events.push(name);
          fixture.reservations.push(args);
          fixture.onReserve?.();
          return {data: fixture.allow};
        }
      });
      export const writeUsageLog = async row => {
        await new Promise(resolve=>setImmediate(resolve));
        fixture.logs.push(row);
        fixture.logged?.();
      };
      export const createRequestBillingReader = () => ({
        balance:async()=>({pro:fixture.pro,monthly:500000}),
        billingAvailability:async()=>({premiumModels:[{id:"fixture/paid"}],budget:600000}),
      });
      export const inactiveGift = {active:false};
      export const giftStatus = async () => inactiveGift;
      export const giftAvailability = async () => null;
      export const getFreeCatalog = async () => [];
      export const routeModel = async input => {
        fixture.events.push("route");
        fixture.routes.push(input);
        const price = {prompt:fixture.price,completion:0,image:0,request:0};
        const paid=input.requested==="fixture/paid";
        return {model:{id:paid?"fixture/paid":"fixture/free",...price},reserve:paid?200:0,maxPrice:price,maxCompletionTokens:1024};
      };
      export const noteFreeRateLimit = () => {};
      export const noteUnexpectedFreeCost = () => {};
      export const notePlannerOutcome = () => {};
      export const observeModelHealth = async () => {};
      export const PDF_PAGE_LIMIT = 10;
      export const extractPdfText = () => {throw Error("Unexpected PDF")};
      export const extractPdfPages = extractPdfText;
    `}));
  }}],
});
const {POST,fixture,withJobDeadline} = await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
const usage = {cost:0,prompt_tokens:12,completion_tokens:3};
const answer = {content:"Merhaba!",reasoning:"internal"};
const request = (body={},signal) => new Request("https://fixture.invalid/api/chat", {
  method:"POST",signal,headers:{"Content-Type":"application/json"},
  body:JSON.stringify({messages:[{role:"user",content:"Merhaba"}],stream:false,...body}),
});
test.beforeEach(()=>{
  Object.assign(fixture,{
    user:{id:crypto.randomUUID()},events:[],requests:[],routes:[],logs:[],reservations:[],
    allow:true,price:0,onReserve:null,pro:false,settlements:[],logged:null,
    response:()=>Response.json({choices:[{message:answer,finish_reason:"stop"}],usage}),
  });
});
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
