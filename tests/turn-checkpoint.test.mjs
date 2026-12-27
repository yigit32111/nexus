import {build} from "esbuild";
import test from "node:test";
import assert from "node:assert/strict";

// Run the real route against a deterministic row-lock fixture. Only the SQL
// adapter, session and the downstream model handler are replaced.
const bundle=await build({
 stdin:{resolveDir:process.cwd(),contents:`
   export {GET,POST} from "./app/api/chat/turns/route";
   export {db} from "turn-db";
 `},
 platform:"node",format:"esm",bundle:true,write:false,
 plugins:[{name:"turn-fixture",setup(builder){
  builder.onResolve({filter:/^(.*\/billing\/work-access|turn-db|next\/server|.*\/utils\/supabase\/(server|admin)|\.\.\/route)$/},()=>({path:"db",namespace:"fixture"}));
  builder.onLoad({filter:/^db$/,namespace:"fixture"},()=>({contents:`
     export const hasWorkAccess=async()=>true;
     export const workRequired=()=>Response.json({code:"subscription_required"},{status:403});

   export const db={};
   export const createClient=()=>({auth:{getUser:async()=>({data:{user:db.account?{id:db.account}:null}})}});
   export const createAdminClient=()=>db;
   export const NextRequest=Request;
   export const after=()=>{db.dispatched=true;throw Error("Unexpected dispatch");};
   export const POST=after;
  `}));
 }}],
});
const {db,GET,POST}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
const account="fixture",id=crypto.randomUUID();
const req=(owner=account,body={action:"cancel",id})=>{
 const url=new URL("https://fixture.invalid/api/chat/turns");
 return Object.assign(new Request(url,{method:"POST",headers:{"Content-Type":"application/json","X-Nexus-Chat-Account":owner},body:JSON.stringify(body)}),{nextUrl:url});
};
test.beforeEach(()=>{
 Object.assign(db,{account,calls:[],dispatched:false,
  job:{id,chat_id:"c",status:"running",expires_at:new Date(Date.now()+240000).toISOString()},
  message:{id,serverTurnId:id,role:"assistant",content:"old",pendingTurn:true},
  from(name){
   const eqs={};
   return {select(){return this;},eq(k,v){eqs[k]=v;return this;},abortSignal(){return this;},
    async maybeSingle(){
     db.calls.push({name,eqs});
     if(eqs.user_id!==account)return {error:true};
     if(name==="nexus_chat_turns")return {data:{...db.job}};
     if(name==="nexus_chats"&&eqs.id==="c")return {data:{id:"c",user_id:account,messages:[{...db.message}],updated_at:new Date().toISOString()}};
     return {error:true};
    }};
  },
  rpc(name,args){
   db.calls.push({name,args});
   return {async abortSignal(){
    if(name!=="nexus_checkpoint_chat_turn"||args.p_user!==account)return {error:true};
    if(args.p_id!==id||db.job.status!=="running")return {data:false};
    db.message={...db.message,content:"newest checkpoint",...args.p_message,pendingTurn:false};
    db.job.status=args.p_status;
    return {data:true};
   }};
  }});
});
test("cancel atomically preserves the latest checkpoint and repeated cancellation cannot replace a terminal answer",async()=>{
 for(const status of ["cancelled","completed"]){
  if(status==="completed"){db.job.status=status;db.message.completionStatus="complete";}
  const response=await POST(req());
  assert.equal(response.status,200);
  const row=await response.json();
  assert.equal(row.chat.messages[0].content,"newest checkpoint");
  assert.equal(row.job.status,status);
  assert.equal(row.chat.messages[0].completionStatus,status==="completed"?"complete":"stopped");
 }
 assert.equal(db.calls[0].name,"nexus_checkpoint_chat_turn");
 assert.equal("content" in db.calls[0].args.p_message,false);
 assert.equal(db.calls.filter(c=>c.name==="nexus_chats").length,2);
 assert.equal(db.dispatched,false);
});
test("expiring an orphaned job preserves the latest partial output",async()=>{
 db.job.expires_at=new Date(0).toISOString();
 const response=await GET(req());
 assert.equal(response.status,200);
 const row=await response.json();
 assert.equal(row.job.status,"interrupted");
 assert.equal(row.chat.messages[0].content,"newest checkpoint");
 assert.equal(row.chat.messages[0].pendingTurn,false);
 assert.equal(db.dispatched,false);
});
test("anonymous and stale-session status reads, starts and cancellations never access the admin client",async()=>{
 for(const handler of [GET,POST]){
  db.account=null;
  assert.equal((await handler(req())).status,401);
  db.account=account;
  assert.equal((await handler(req("other"))).status,409);
 }
 const body={id,chat:{id:"c",title:"Test",messages:[]},request:{chatId:"c",preferences:{cloudMemoryAccountId:"stale"}}};
 assert.equal((await POST(req(account,body))).status,409);
 assert.deepEqual(db.calls,[]);
 assert.equal(db.dispatched,false);
});
test("a different running turn cannot be cancelled or displaced by a stale tab",async()=>{
 const nextId=crypto.randomUUID();
 assert.equal((await POST(req(account,{id:nextId,action:"cancel"}))).status,409);
 const messages=[{id:"u",role:"user",content:"test",createdAt:1},{id:nextId,role:"assistant",content:"",createdAt:2}];
 const response=await POST(req(account,{id:nextId,chat:{id:"c",title:"Test",messages},request:{chatId:"c"}}));
 assert.equal(response.status,409);
 assert.equal(db.job.status,"running");assert.equal(db.dispatched,false);
 assert.equal(db.calls.some(c=>c.name==="nexus_begin_chat_turn"),false);
});
test("over 500 messages and 2 MB reach the atomic turn claim without a second transcript",async()=>{
 db.job.status="interrupted";
 const next=crypto.randomUUID();
 const messages=Array.from({length:510},(_,i)=>({id:"m"+i,role:"user",content:"a".repeat(4200)}));
 messages.push({id:next,role:"assistant",content:""});
 let attempts=0;
 db.rpc=(name,args)=>({async abortSignal(){
  assert.equal(name,"nexus_begin_chat_turn");
  assert.equal(args.p_messages.length,511);
  assert.equal(args.p_messages[0].content.length,4200);
  attempts++;
  return {data:"too_large"};
 }});
 const response=await POST(req(account,{id:next,chat:{id:"c",title:"Test",messages},request:{chatId:"c"}}));
 assert.equal(attempts,1);
 assert.equal(response.status,413);
 assert.equal(db.dispatched,false);
});
