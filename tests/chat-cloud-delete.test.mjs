import test from "node:test";
import assert from "node:assert/strict";
import {deleteCloudChats} from "../lib/chat/cloud-delete.ts";
function fixture(result){
 const calls=[];
 const query={delete(){calls.push(["delete"]);return query;},eq(key,value){calls.push(["eq",key,value]);return query;},then(resolve,reject){return Promise.resolve().then(()=>typeof result==="function"?result():result).then(resolve,reject);}};
 return {calls,client:{from(table){calls.push(["from",table]);return query;}}};
}
test("single deletion is constrained to the account and the selected chat",async()=>{
 const f=fixture({error:null});
 assert.equal(await deleteCloudChats(f.client,"account-a",{kind:"single",id:"chat-a"}),true);
 assert.deepEqual(f.calls,[["from","nexus_chats"],["delete"],["eq","user_id","account-a"],["eq","id","chat-a"]]);
});
test("explicit all deletion remains account-scoped; missing or invalid scope never queries",async()=>{
 const f=fixture({error:null});
 assert.equal(await deleteCloudChats(f.client,"account-a",{kind:"all"}),true);
 assert.deepEqual(f.calls,[["from","nexus_chats"],["delete"],["eq","user_id","account-a"]]);
 const invalid=fixture({error:null});
 for(const [account,scope] of [["",{kind:"all"}],["account-a",{kind:"single",id:""}],["account-a",null],["account-a",{kind:"unknown"}]])assert.equal(await deleteCloudChats(invalid.client,account,scope),false);
 assert.deepEqual(invalid.calls,[]);
});
test("database errors, transport rejection and synchronous failure are unsuccessful",async()=>{
 for(const result of [{error:{message:"offline"}},()=>Promise.reject(Error("offline")),null,{}]){
  const f=fixture(result);
  assert.equal(await deleteCloudChats(f.client,"account-a",{kind:"single",id:"chat-a"}),false);
  assert.equal(await deleteCloudChats(f.client,"account-a",{kind:"all"}),false);
 }
 assert.equal(await deleteCloudChats({from(){throw Error("offline")}},"account-a",{kind:"all"}),false);
});
