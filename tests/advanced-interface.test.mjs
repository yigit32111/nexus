import assert from "node:assert/strict";
import test from "node:test";
import {build} from "esbuild";
import {readSseData} from "../lib/core/sse-data.ts";
import {memoryCommand,temporaryMemoryKey} from "../lib/workspace/memory-lifecycle.ts";

const bundle=await build({stdin:{resolveDir:process.cwd(),contents:`
 export {POST} from "./app/api/research/route";
 export {fixture} from "fixture";`},
 write:false,platform:"node",format:"esm",bundle:true,
 define:{"process.env":JSON.stringify({NEXUS_ADVANCED_RESEARCH:"true"})},
 banner:{js:'const fetch=(...args)=>fixture.fetch(...args);'},
 plugins:[{name:"local",setup(b){
  b.onResolve({filter:/^(.*\/billing\/work-access|fixture|server-only|next\/server|.*supabase\/server|.*core\/budget)$/},()=>({path:"fixture",namespace:"local"}));
  b.onLoad({filter:/.*/,namespace:"local"},()=>({contents:`
     export const hasWorkAccess=async()=>fixture.subscribed===true;
     export const workRequired=()=>Response.json({code:"subscription_required"},{status:403});

   export const fixture={};
   export const NextResponse=Response;
   export const createClient=()=>({auth:{getUser:async()=>({data:{user:fixture.user}})}});
   export const reserveRequest=async()=>fixture.allow;
  `}));
 }}],
});
const {POST,fixture}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
const request=(query="Local study",accept="text/event-stream")=>new Request("https://fixture.invalid/api/research",{
 method:"POST",headers:{"Content-Type":"application/json",accept},body:JSON.stringify({query}),
});
test("standalone research authenticates and reserves before any network or event",async()=>{
 assert.equal((await POST(request())).status,401);
 fixture.user={id:"fixture"};
 assert.equal((await POST(request())).status,403);
 fixture.subscribed=true;
 assert.equal((await POST(request("API key secret"))).status,400);
 assert.equal((await POST(request())).status,429);
});
test("real stream stages and legacy JSON survive provider failure without fabricated sources",async()=>{
 fixture.user={id:"fixture"};fixture.subscribed=true;fixture.allow=true;
 fixture.fetch=async url=>new URL(url).origin==="https://en.wikipedia.org"?Response.json({query:{pages:[{pageid:42,title:"Example",extract:"Local text"}]}}):new Response(null,{status:503});
 assert.equal((await fixture.fetch("https://en.wikipedia.org.example.invalid/")).status,503);
 const response=await POST(request());
 const frames=[];
 for await(const frame of readSseData(response.body))frames.push(JSON.parse(frame));
 const final=frames.pop();
 assert.deepEqual(frames.map(f=>f.stage),["planning","searching","reading","comparing","checking","preparing"]);
 assert.equal(final.result.sources[0].url,"https://en.wikipedia.org/?curid=42");
 assert.equal(final.result.unavailable.length,2);
 assert.deepEqual(await (await POST(request("Local study","application/json"))).json(),final.result);
});
test("forget, update and overview commands require review, temporary flags are scoped",()=>{
 for(const q of ["Bunu unut.","NEXUS hakkındaki eski sürüm bilgilerini unut.","Benimle ilgili neleri hatırlıyorsun?","Bu bilgiyi güncelle.","Bu projeye ait hafızayı temizle."])assert.ok(memoryCommand(q),q);
 assert.equal(memoryCommand("Birisi bunu unut dedi"),false);
 assert.notEqual(temporaryMemoryKey("a","b"),temporaryMemoryKey("b","a"));
});

const webRequest=(query,depth="standard",account="fixture")=>new Request("https://fixture.invalid/api/research",{
 method:"POST",headers:{"Content-Type":"application/json","X-Nexus-Chat-Account":account},body:JSON.stringify({query,scope:"web",depth}),
});
test("Work web search respects account, privacy, quota and dated results",async()=>{
 fixture.user={id:"fixture"};fixture.subscribed=true;fixture.allow=true;
 let calls=0;
 fixture.fetch=async(url,options)=>{
  calls++;
  assert.equal(options.cache,"no-store");
  if(new URL(url).hostname==="www.python.org")return new Response('<a href="/downloads/release/python-3130/">Download Python 3.13.0</a>');
  if(new URL(url).hostname==="tr.wikipedia.org")return Response.json({query:{pages:[{pageid:8,title:"Old",extract:"Not current"}]}});
  return new Response(null,{status:503});
 };
 assert.equal((await POST(webRequest("NASA","deep","other"))).status,409);
 assert.equal((await POST(webRequest("arkadaşımın telefon numarası"))).status,400);
 assert.equal((await POST(webRequest("do not search NASA"))).status,400);
 fixture.allow=false;
 assert.equal((await POST(webRequest("Python güncel sürümü"))).status,429);
 assert.equal(calls,0);
 fixture.allow=true;
 const result=await (await POST(webRequest("En güncel Python sürümü nedir?"))).json();
 assert.equal(result.sources.length,1);
 assert.equal(result.sources[0].url,"https://www.python.org/downloads/");
 assert.equal(result.passes,1);
 assert.match(result.asOf,/^\d{4}-\d{2}-\d{2}$/);
 assert.equal((await POST(webRequest("Bugünün teknoloji haberleri"))).status,502);
});
test("deep Work search performs a bounded second lookup for missing evidence",async()=>{
 fixture.user={id:"fixture"};fixture.subscribed=true;fixture.allow=true;
 const queries=new Set();
 fixture.fetch=async url=>{
  const u=new URL(url);
  if(u.hostname!=="tr.wikipedia.org")return new Response(null,{status:503});
  queries.add(u.searchParams.get("gsrsearch"));
  return Response.json({query:{pages:[{pageid:123,title:"Mars",extract:"Mars is a planet."}]}});
 };
 const result=await (await POST(webRequest("Mars","deep"))).json();
 assert.equal(result.sources.length,1);
 assert.ok(queries.size>=2);
 assert.ok(result.passes>=2&&result.passes<=7);
});
