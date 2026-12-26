import test from "node:test";
import assert from "node:assert/strict";
import {preferenceSnapshot,recordForgetting,savePreferences,reconcilePreferences} from "../lib/chat/preference-state.ts";
import {memoryConsent,summaryRestricted} from "../lib/workspace/memory-consent.ts";
import {addMemoryRecord,memoryConflicts,recallCandidates} from "../lib/workspace/memory-records.ts";
import {recallChats,summarizeHistory} from "../lib/workspace/intelligence.ts";

const user="fixture-account";
const item=(id,text,category="Profil")=>({id,text,approved:true,category,createdAt:Number(id)});
const approved=item("1","Adım Deniz.");
const initial={user_id:user,updated_at:"2026-03-15T01:02:03.456789+00:00",prefs:{
 memoryMode:"hybrid",historyRecall:true,memoryItems:[approved],memoryPins:["1"],chatSpendingPreference:"capped",
}};
const snapshot=row=>preferenceSnapshot(user,row,null);
function store(seed){
 const db={row:structuredClone(seed),writes:[],reads:0,
  from(table){
   assert.equal(table,"nexus_user_settings");
   const filter={};
   let values,create=false;
   return {
    select(){return this;},eq(k,v){filter[k]=v;return this;},is(k,v){filter[k]=v;return this;},
    update(row){values=row;return this;},insert(row){values=row;create=true;return this;},
    abortSignal(signal){signal.throwIfAborted();return this;},
    async maybeSingle(){
     assert.equal(create?values.user_id:filter.user_id,user);
     if(!values){db.reads++;return {data:structuredClone(db.row)};}
     db.writes.push({...filter});
     if(db.outage)return {error:{code:"unavailable"}};
     if(create&&db.row)return {error:{code:"23505"}};
     if(!create&&(!db.row||!Object.hasOwn(filter,"updated_at")||filter.updated_at!==db.row.updated_at))return {data:null};
     db.row={...db.row,...values};
     return {data:{user_id:user,updated_at:db.row.updated_at}};
    },
   };
  }};
 return db;
}
const send=(db,device,local)=>savePreferences(db,device,local,new AbortController().signal);

test("two devices: a newer deletion and revocation survive a stale theme change without a blind upsert",async()=>{
 const db=store(initial),a=snapshot(initial),b=snapshot(initial);
 const cleared=recordForgetting(a.value,{...a.value,memoryMode:"off",historyRecall:false,memoryItems:[],memoryPins:[]},400);
 await send(db,a,cleared);
 const result=await send(db,b,{...b.value,theme:"light"});
 assert.equal(result.snapshot.value.theme,"light");
 assert.equal(db.row.prefs.memoryMode,"off");assert.deepEqual(db.row.prefs.memoryItems,[]);
 assert.equal(db.row.prefs.memoryForgetBefore,400);assert.equal(db.reads,1);
 assert.equal(db.writes.length,3);assert.equal(db.writes[1].updated_at,initial.updated_at);
 assert.notEqual(db.writes[1].updated_at,db.writes[2].updated_at);
});
test("failed or foreign reads and deleted cloud settings cannot re-authorize stale cached data",async()=>{
 for(const value of [preferenceSnapshot(user,null,Error(),initial.prefs),preferenceSnapshot(user,{...initial,user_id:"another"},null,initial.prefs)]){
  assert.equal(value.available,false);assert.deepEqual(value.value.memoryItems,[]);
  assert.equal(value.value.memoryMode,"off");assert.equal(value.value.chatSpendingPreference,undefined);
  const db=store(initial);await assert.rejects(send(db,value,value.value),/unverified/);
  assert.equal(db.writes.length,0);
 }
 const deleted=store(null),old=snapshot(initial);
 const result=await send(deleted,old,{...old.value,theme:"light"});
 assert.equal(result.conflicted,true);assert.equal(deleted.row,null);assert.deepEqual(result.snapshot.value.memoryItems,[]);
});
test("initial inserts compete safely, and a Supabase failure is never acknowledged",async()=>{
 const db=store(initial),device=snapshot(null);
 const {snapshot:result}=await send(db,device,{...device.value,theme:"light"});
 assert.equal(result.value.theme,"light");assert.deepEqual(result.value.memoryItems,[approved]);
 db.outage=true;
 await assert.rejects(send(db,result,{...result.value,theme:"dark"}),/settings-write/);
 assert.equal(db.row.prefs.theme,"light");
 await assert.rejects(savePreferences(db,result,result.value,AbortSignal.abort()),{name:"AbortError"});
});
test("simultaneous memory edits keep explicit opt-outs and never union deleted records",()=>{
 const value=snapshot(initial).value;
 const remote={...value,memoryItems:[item("2","My name is Ali")]};
 const local={...value,memoryItems:[{...approved,text:"Adım Efe"}],historyRecall:false};
 const {merged,conflicted}=reconcilePreferences(value,local,remote);
 assert.equal(conflicted,true);assert.deepEqual(merged.memoryItems,remote.memoryItems);assert.equal(merged.historyRecall,false);
});
test("approval, session revocation, project isolation and expiry are checked again before recall",()=>{
 const local="• [Profil] Adım Deniz.";
 const prefs=snapshot(initial).value;
 const read=(p,other=prefs,project=false)=>memoryConsent(p,local,other,"Adım ne?",project);
 assert.equal(read(prefs).memory,local);
 for(const response of [read(prefs,{...prefs,memoryItems:[]}),read(prefs,{...prefs,memoryMode:"off"}),
   read({...prefs,memoryMode:"off"}),read(prefs,prefs,true),read(prefs,{...prefs,memoryItems:[{...approved,approved:false}]})])assert.equal(response.memory,"");
 assert.equal(read(prefs,{...prefs,historyRecall:false}).historyRecall,false);
 assert.equal(read({...prefs,cloudMemory:true}).cloudMemory,false);
});
test("paused or revoked messages and sensitive content cannot re-enter derived history",()=>{
 const rows=[
  {role:"user",content:"Tenis eski",createdAt:50},
  {role:"user",content:"Tenis özel",createdAt:250,memoryExcluded:true},
  {role:"user",content:"Tenis api key abc",createdAt:250},
  {role:"assistant",content:"Tenis yarım",pendingTurn:true},
  {role:"user",content:"Tenis güncel",createdAt:250},
 ];
 assert.equal(recallChats([{id:"other",title:"Tenis eski",messages:rows}],"Tenis","now",null,"chat",100),"Sohbet: Tenis güncel");
 assert.equal(summarizeHistory(rows.slice(1)),"user: Tenis güncel");
 const base=snapshot(initial).value;
 assert.equal(summaryRestricted(rows,base),true);
 assert.equal(summaryRestricted([],recordForgetting(base,{...base,memoryItems:[]},123)),true);
});
test("unrelated project versions and superseded history are excluded from current project recall",()=>{
 const rows=[{id:"p",messages:["Atlas 1.0 sürümünde.","Atlas 2.0 sürümünde.","Atlas Blue 3.0 sürümünde."].map((content,i)=>({content,role:"user",createdAt:i+1}))}];
 const result=recallChats(rows,"Atlas sürümü","now",null,"chat");
 assert.match(result,/2\.0/);assert.doesNotMatch(result,/1\.0|Blue/);
});
test("English and Turkish profile fields share conflict resolution, normalized punctuation does not duplicate",()=>{
 assert.equal(memoryConflicts([approved],item("2","My name is Ali")).length,1);
 assert.equal(recallCandidates([item("1","I am 29 years old"),item("2","30 yaşındayım")]).length,0);
 assert.equal(addMemoryRecord([approved],item("3","Adım Deniz")).length,1);
});

test("an unconfirmed first write cannot replace a restored appearance with an empty server profile",async()=>{
 const base=snapshot(null);
 const prefs={...base.value,appearance:{...base.value.appearance,accent:"ocean"}};
 const table={select(){return this;},insert(){return this;},eq(){return this;},abortSignal(){return this;},
  async maybeSingle(){return {data:null,error:null};}};
 await assert.rejects(send({from:()=>table},base,prefs),/settings-unconfirmed/);
 assert.equal(prefs.appearance.accent,"ocean");
 assert.equal(base.version,undefined);
});
