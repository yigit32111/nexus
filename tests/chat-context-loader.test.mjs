import test from "node:test";
import assert from "node:assert/strict";
import {loadChatContext} from "../lib/chat/context-loader.ts";

function fixture(results={}){
 const reads=[];
 const client={from(table){
  const calls=[];reads.push({table,calls});
  const q={then(resolve,reject){return Promise.resolve(results[table]??{data:[],error:null}).then(resolve,reject)}};
  for(const method of ["select","eq","is","neq","order","limit","maybeSingle"]){
   q[method]=(...args)=>{calls.push([method,...args]);return q;};
  }
  return q;
 }};
 return {client,reads};
}
const scope={userId:"account-a",gemId:"",projectId:null,chatId:null,recallEnabled:false};

test("no optional reads without scope or recall consent",async()=>{
 const f=fixture();
 assert.deepEqual(await loadChatContext(f.client,scope),{docResult:null,projectResult:null,historyResult:null});
 assert.deepEqual(f.reads,[]);
});
test("all scoped reads constrain the verified account and existing limits",async()=>{
 const f=fixture();
 await loadChatContext(f.client,{...scope,gemId:"gem-a",projectId:"project-a",chatId:"chat-a",recallEnabled:true});
 assert.deepEqual(f.reads,[
  {table:"nexus_gem_docs",calls:[["select","id, file_name, content"],["eq","user_id","account-a"],["eq","gem_id","gem-a"],["limit",120]]},
  {table:"nexus_projects",calls:[["select","name,instructions,notes"],["eq","id","project-a"],["eq","user_id","account-a"],["maybeSingle"]]},
  {table:"nexus_chats",calls:[["select","id,title,messages,project_id"],["eq","user_id","account-a"],["eq","archived",false],["order","updated_at",{ascending:false}],["limit",12],["eq","project_id","project-a"],["neq","id","chat-a"]]}
 ]);
});
test("global recall excludes project chats and respects the account scope",async()=>{
 const f=fixture();
 await loadChatContext(f.client,{...scope,userId:"account-b",recallEnabled:true});
 assert.equal(f.reads.length,1);
 const calls=f.reads[0].calls;
 assert.ok(calls.some(c=>JSON.stringify(c)===JSON.stringify(["eq","user_id","account-b"])));
 assert.ok(calls.some(c=>JSON.stringify(c)===JSON.stringify(["is","project_id",null])));
 assert.ok(!calls.some(c=>c[0]==="neq"));
});
test("project and Gem access do not imply history recall consent",async()=>{
 const f=fixture();
 await loadChatContext(f.client,{...scope,gemId:"gem-a",projectId:"project-a"});
 assert.deepEqual(f.reads.map(r=>r.table),["nexus_gem_docs","nexus_projects"]);
});
test("parallel authorized reads retain separate results including errors",async()=>{
 const f=fixture({nexus_gem_docs:{data:null,error:{message:"fixture"}},nexus_projects:{data:{name:"example"},error:null},nexus_chats:{data:[],error:null}});
 const result=await loadChatContext(f.client,{...scope,gemId:"gem-a",projectId:"project-a",recallEnabled:true});
 assert.equal(result.docResult.error.message,"fixture");
 assert.equal(result.projectResult.data.name,"example");
 assert.deepEqual(result.historyResult.data,[]);
});
test("missing authenticated account fails before issuing any read",async()=>{
 const f=fixture();
 await assert.rejects(loadChatContext(f.client,{...scope,userId:"",gemId:"gem-a"}),/CHAT_CONTEXT_ACCOUNT_REQUIRED/);
 assert.deepEqual(f.reads,[]);
});
