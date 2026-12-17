import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decodeTurnSnapshot,cloudSupersedesTurnDraft,followChatTurn,turnMessage,validTurnVersion,turnPollDelay} from "../lib/chat/resumable-turn.ts";
import {planChatWrites} from "../lib/chat/sync-state.ts";
const id="44e0ab20-5e0b-45bb-9553-0b9e0f022b5a",account="test-account";
const user={id:"u",role:"user",content:"Question",createdAt:1},pending={id,role:"assistant",content:"",serverTurnId:id,pendingTurn:true,createdAt:2};
const answer={...pending,pendingTurn:false,content:"Recovered answer",completionStatus:"complete"};
const job={id,chat_id:"chat-1",status:"running",expires_at:new Date(Date.now()+240000).toISOString()};
const row={id:"chat-1",user_id:account,title:"Question",messages:[user,pending],updated_at:"2026-12-15T10:00:00Z",project_id:null,pinned:false,archived:false};
test("foreign and malformed turn snapshots are rejected",()=>{
 assert.throws(()=>decodeTurnSnapshot({job,chat:{...row,user_id:"other"}},account));
 assert.throws(()=>decodeTurnSnapshot({job:{...job,id:"invalid"},chat:row},account));
 assert.deepEqual(decodeTurnSnapshot({job:null,chat:null},account).job,null);
});
test("reload follows the existing job through GET only and restores its final answer",async()=>{
 const original=globalThis.fetch;let calls=0;
 try{
  globalThis.fetch=async(url,options)=>{calls++;assert.match(url,/^\/api\/chat\/turns\?since=/);assert.equal(options.method,undefined);
   return Response.json({job:{...job,status:"completed"},chat:{...row,updated_at:"2026-12-15T10:00:01Z",messages:[user,answer]}})};
  const observed=[];
  const final=await followChatTurn({account,id,signal:new AbortController().signal,initial:{job,chat:row},observe:s=>observed.push(s.job.status),onConnectionLost:()=>assert.fail("Unexpected failure")});
  assert.deepEqual(observed,["running","completed"]);assert.equal(calls,1);assert.equal(turnMessage(final).content,"Recovered answer");
 }finally{globalThis.fetch=original}
});
test("stale pending drafts cannot replace the authoritative server reply",()=>{
 const cloud={id:"chat-1",title:"Question",messages:[user,answer],updatedAt:2,cloudVersion:"new"};
 const draft={...cloud,cloudVersion:"old",messages:[user,pending]};
 assert.equal(cloudSupersedesTurnDraft(cloud,draft),true);
 assert.equal(cloudSupersedesTurnDraft(cloud,{...draft,messages:[user]}),true);
 assert.equal(cloudSupersedesTurnDraft(cloud,{...draft,messages:[user,{...pending,id:"different",serverTurnId:"different"}]}),false);
 assert.equal(planChatWrites([draft],new Set([draft.id]),account).length,0);
 assert.equal(planChatWrites([cloud],new Set([cloud.id]),account).length,1);
});
test("server claim is atomic, private and tied to the existing chat; polling is not generation",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const sql=read("docs/database/resumable-chat-turns.sql"),route=read("app/api/chat/turns/route.ts");
 assert.match(sql,/pg_advisory_xact_lock/);assert.match(sql,/c.updated_at is distinct from p_expected/);assert.match(sql,/references public.nexus_chats\(id\) on delete cascade/);
 assert.match(sql,/security invoker/);assert.match(sql,/revoke all on function public.nexus_begin_chat_turn/);
 assert.match(route,/after\(\(\)=>execute\(uid,id,body\)\)/);
 assert.match(route,/if\(data==="existing"\)return accountJson/);
 assert.match(route,/if\(await account\(\)!==uid\)/);
});

test("poll interval backs off only for unchanged accepted turns and resets on progress",()=>{
 assert.deepEqual([0,1,2,4,5,100].map(n=>turnPollDelay(true,n)),[1500,1500,2500,2500,3500,3500]);
 assert.equal(turnPollDelay(false,100),800);
});
test("conditional snapshot timestamps retain exact database precision and reject filter syntax",()=>{
 for(const value of ["2026-12-15T10:00:00Z","2026-12-15T10:00:00.123456+00:00"])assert.equal(validTurnVersion(value),true);
 for(const value of [null,"","not-a-date","2026-12-15T10:00:00Z,or.foo","2026-12-15","2026-12-15T10:00:00.1234567Z"])assert.equal(validTurnVersion(value),false);
});
test("running snapshots filter versions in the database and terminal reads are unconditional",()=>{
 const route=readFileSync(new URL("../app/api/chat/turns/route.ts",import.meta.url),"utf8");
 assert.match(route,/conditional=job.status==="running"&&validTurnVersion\(since\)/);
 assert.match(route,/query=query\.neq\("updated_at",since\)/);
 assert.match(route,/if\(!chat.data\)return conditional\?\{job,chat:null\}:\{job:null,chat:null\}/);
 assert.match(route,/\.eq\("user_id",uid\)\.eq\("id",id\)\.eq\("status","running"\)/);
});
