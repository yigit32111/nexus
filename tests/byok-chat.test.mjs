import assert from "node:assert/strict";
import test from "node:test";
import {build} from "esbuild";
import {randomUUID,randomBytes} from "node:crypto";
import {seal} from "../lib/ai/byok/vault.ts";
import {identity} from "../lib/ai/types.ts";

// Exercise the real BYOK service and adapter with only the DB boundary replaced.
// No external HTTP client is reachable from this bundle.
const fixture=await build({
 entryPoints:["lib/ai/byok/chat.ts"],bundle:true,write:false,platform:"node",format:"esm",
 banner:{js:"const fetch=(...args)=>globalThis.fixture.send(...args);"},
 plugins:[{name:"isolated",setup(b){
  b.onResolve({filter:/^(server-only|.*utils\/supabase\/admin)$/},()=>({path:"admin",namespace:"fixture"}));
  b.onLoad({filter:/.*/,namespace:"fixture"},()=>({contents:"export const createAdminClient=()=>globalThis.fixture.db;"}));
 }}],
});
const {personalChat}=await import("data:text/javascript;base64,"+Buffer.from(fixture.outputFiles[0].contents).toString("base64"));
const id=randomUUID(),user=randomUUID(),key=randomBytes(20).toString("hex");
const row={budget:{daily:null,monthly:null,perRequest:null},id,user_id:user,provider:"openai",revision:randomUUID(),enabled:true,status:"CONNECTED",models:[{id:"gpt-test"}]};
const config={NEXUS_BYOK_ENABLED:"true",NEXUS_BYOK_OPENAI_ENABLED:"true",NEXUS_BYOK_KEY_VERSION:"v1",NEXUS_BYOK_KEYRING:JSON.stringify({v1:randomBytes(32).toString("hex")})};
Object.assign(process.env,config);
const envelope=seal(row,key,config);
const payload={model:identity(row,"gpt-test"),funding:"personal_api",recipient:"openai",consent:"latest",stream:true,personalRequestId:randomUUID()};
const turns=[{role:"user",content:"private history"},{role:"assistant",content:"previous reply"},{role:"user",content:"new"}];
const run=(body={},account=user)=>personalChat(new Request("https://fixture.invalid/api/chat",{headers:{"X-Nexus-Chat-Account":account}}),user,{...payload,...body},turns);
let dispatches,reservations,writes,decision;
test.beforeEach(()=>{
 dispatches=[];reservations=[];writes=[];decision="OK";
 globalThis.fixture={
  db:{
   from(table){
    const data=({nexus_byok_flags:{enabled:true,disabled:[]},nexus_provider_connections:[row],nexus_provider_credentials:{envelope}})[table];
    assert.ok(data||table==="nexus_byok_usage");
    return {data,select(){return this;},eq(){return this;},single(){return this;},update(value){writes.push(value);return this;}};
   },
   rpc(name,args){reservations.push([name,args]);return {data:decision};},
  },
  send(url,options){
   dispatches.push(JSON.parse(options.body));
   assert.equal(options.headers.Authorization,"Bearer "+key);
   assert.equal(url,"https://api.openai.com/v1/chat/completions");
   return new Response('data: {"choices":[{"delta":{"content":"Hello"}}]}\n\ndata: {"usage":{"prompt_tokens":20,"completion_tokens":2}}\n\ndata: [DONE]\n\n');
  },
 };
});
test.after(()=>{delete globalThis.fixture;for(const name of Object.keys(config))delete process.env[name];});
for(const plan of ["Free","Pro","Pro Plus"])test(plan+" cannot influence the personal funding path",async()=>{
 const result=await run({plan,user_id:randomUUID(),cost:0});
 const body=await result.text();
 assert.match(body,/Hello/);assert.match(body,/\[DONE\]/);
 assert.equal(reservations.length,1);
 assert.equal(reservations[0][0],"nexus_byok_reserve");
 assert.equal(reservations[0][1].p_user,user);
 assert.deepEqual(dispatches[0].messages,turns.slice(-1));
 assert.equal(writes.length,1);assert.equal(writes[0].input_tokens,20);
 assert.ok(!JSON.stringify([body,writes,reservations,dispatches]).includes(key));
});
test("invalid consent, stale tab, attachments and memory cannot reach provider",async()=>{
 for(const change of [{consent:null},{recipient:"groq"},{memory:"private"},{attachments:[{}]},{preferences:{webSearch:true}},{funding:"nexus_credits"}]){
  assert.equal((await run(change)).ok,false);
 }
 assert.equal((await run({},randomUUID())).ok,false);
 assert.equal(dispatches.length+reservations.length,0);
});
test("duplicate and exhausted reservations stop dispatch with no fallback",async()=>{
 for(decision of ["DUPLICATE","BUDGET_EXCEEDED","CONNECTION_DISABLED"])assert.equal((await run()).ok,false);
 assert.equal(dispatches.length,0);
});
test("disabled server does not contact provider",async()=>{
 process.env.NEXUS_BYOK_ENABLED="false";
 try{assert.equal((await run()).ok,false);assert.equal(dispatches.length+reservations.length,0);}
 finally{process.env.NEXUS_BYOK_ENABLED="true";}
});
test("unpriced strict budgets fail before a provider or ledger request",async()=>{
 for(const period of ["daily","monthly","perRequest"]){
  row.budget[period]=1;
  try{
   const res=await run();
   assert.equal((await res.json()).code,"PRICE_UNAVAILABLE");
   assert.deepEqual([dispatches.length,reservations.length,writes.length],[0,0,0]);
  }finally{row.budget[period]=null;}
 }
});
test("terminal usage survives cumulative placeholders and settles once",async()=>{
 const frames=[
  {choices:[{delta:{content:"A"}}],usage:{prompt_tokens:30,completion_tokens:1}},
  {type:"message_stop",usage:{prompt_tokens:0,completion_tokens:7}},
 ];
 globalThis.fixture.send=()=>new Response(frames.map(f=>"data: "+JSON.stringify(f)+"\n\n").join(""));
 const body=await (await run()).text();
 assert.match(body,/\[DONE\]/);
 assert.equal(writes.length,1);
 assert.equal(writes[0].input_tokens,30);
 assert.equal(writes[0].output_tokens,7);
 assert.equal(writes[0].status,"success");
});
test("partial stream failure retains the reservation and never retries",async()=>{
 let calls=0;
 globalThis.fixture.send=()=>{
  calls++;
  return new Response('data: {"choices":[{"delta":{"content":"A"}}]}\n\ndata: {"error":{"code":429,"message":"'+key+'"}}\n\n');
 };
 const body=await (await run()).text();
 assert.ok(!body.includes(key));
 assert.match(body,/"type":"error"/);
 assert.doesNotMatch(body,/\[DONE\]/);
 assert.deepEqual([reservations.length,calls,writes.length],[1,1,1]);
 assert.equal(writes[0].estimated,null);
 assert.equal(writes[0].status,"STREAM_INTERRUPTED");
});
test("failed settlement cannot be overwritten by an interruption",async()=>{
 const original=globalThis.fixture.db.from;
 globalThis.fixture.db.from=table=>{
  if(table!=="nexus_byok_usage")return original(table);
  return {update(value){writes.push(value);throw Error("unavailable");}};
 };
 const body=await (await run()).text();
 assert.match(body,/"type":"error"/);
 assert.deepEqual(writes.map(v=>v.status),["success"]);
 assert.equal(dispatches.length,1);
});
