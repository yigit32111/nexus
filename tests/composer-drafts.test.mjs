import test from "node:test";
import assert from "node:assert/strict";
import {
  changeDraft,composerKey,persistComposers,readComposers,retainUnsentShell,transferDraft,
} from "../lib/chat/composer-drafts.ts";

const account="student-a";
const key=composerKey(account);
const empty=()=>({account,entries:new Map()});
const write=(book,id,text)=>changeDraft(book,account,id,()=>({text}));
function tab(){
  const data=new Map();
  return {
    limit:Infinity,
    getItem:key=>data.get(key)??null,
    removeItem:key=>data.delete(key),
    setItem(key,value){
      if(value.length>this.limit)throw new Error("quota exceeded");
      data.set(key,value);
    },
  };
}

test("only composer text, IDs and the attachment reminder cross a reload",()=>{
  const store=tab();
  const text="  Merhaba 🔬\nİkinci satır  ";
  const book=changeDraft(empty(),account,"alpha",()=>({text,needsFiles:true,
    messages:[{content:"private"}],files:[{name:"private.jpg"}],reasoning:"private"}));
  assert.ok(persistComposers(store,book,"alpha"));
  assert.deepEqual(JSON.parse(store.getItem(key)),{account,focused:"alpha",entries:[{id:"alpha",text,needsFiles:true}]});
  const {entries,focused}=readComposers(store,account);
  assert.equal(focused,"alpha");
  assert.deepEqual(entries.get(focused),{text,needsFiles:true});
  assert.ok(persistComposers(store,write(book,"alpha",""),"alpha"));
  assert.equal(store.getItem(key),null);
});

test("stale account callbacks and copied snapshots cannot restore another account's prompt",()=>{
  const store=tab(),book=write(empty(),"alpha","personal");
  const other="student-b";
  assert.equal(changeDraft(book,other,"alpha",()=>({text:"changed"})),book);
  assert.equal(transferDraft(book,other,"alpha","work","personal"),book);
  assert.equal(persistComposers(store,{...book,account:""},"alpha"),false);
  persistComposers(store,book,"alpha");
  store.setItem(composerKey(other),store.getItem(key));
  assert.deepEqual(readComposers(store,other),{entries:new Map(),focused:""});
});

test("broken envelopes and invalid rows cannot select a conversation",()=>{
  const store=tab();
  for(const raw of ["{", "x".repeat(256001),JSON.stringify({account,entries:Array(41).fill({id:"id",text:"draft"})})]){
    store.setItem(key,raw);
    assert.equal(readComposers(store,account).entries.size,0);
  }
  store.setItem(key,JSON.stringify({account,focused:"bad",entries:[
    null,{id:"bad",text:123},{id:"",text:"empty id"},{id:"x".repeat(201),text:"bad"},
    {id:"huge",text:"!".repeat(32001)},{id:"ok",text:"",needsFiles:true},
  ]}));
  assert.deepEqual(readComposers(store,account),{entries:new Map([["ok",{text:"",needsFiles:true}]]),focused:""});
});

test("the last 40 edits take priority without evicting in-memory drafts",()=>{
  const store=tab();
  let book=empty();
  for(let i=0;i<41;i++)book=write(book,"chat"+i,"text"+i);
  book=write(book,"chat0","revised");
  assert.equal(persistComposers(store,book,"chat1"),false);
  const {entries,focused}=readComposers(store,account);
  assert.equal(entries.size,40);
  assert.equal(entries.get("chat0").text,"revised");
  assert.ok(!entries.has("chat1"));
  assert.equal(focused,"");
  assert.equal(book.entries.size,41);
});

test("oversize prompts are skipped whole and escaped JSON counts toward the budget",()=>{
  const store=tab();
  let book=write(empty(),"huge","a".repeat(32001));
  for(let i=0;i<5;i++)book=write(book,"chat"+i,"\n".repeat(32000));
  book=write(book,"short","keep");
  assert.equal(persistComposers(store,book,"huge"),false);
  assert.ok(store.getItem(key).length<=256000);
  const {entries}=readComposers(store,account);
  assert.ok(!entries.has("huge"));
  assert.equal(entries.get("short").text,"keep");
  assert.equal(entries.size,4);
  for(const [id,entry] of entries)assert.deepEqual(entry,book.entries.get(id));
});

test("quota failures preserve unchanged drafts and never requeue discarded text",()=>{
  const store=tab();
  const book=write(write(empty(),"A","sent"),"B","keep");
  persistComposers(store,book,"A");
  store.limit=store.getItem(key).length;
  const overflow=write(book,"C","c".repeat(500));
  assert.equal(persistComposers(store,overflow,"C"),false);
  assert.deepEqual(readComposers(store,account).entries,book.entries);
  assert.equal(persistComposers(store,write(overflow,"A",""),"C"),false);
  assert.deepEqual([...readComposers(store,account).entries],[["B",{text:"keep"}]]);
  store.limit=0;
  assert.equal(persistComposers(store,write(overflow,"B","changed"),"B"),false);
  assert.equal(store.getItem(key),null);
});

test("blocked tab storage leaves the in-memory draft editable",()=>{
  const blocked=()=>{throw new Error("denied")};
  const store={getItem:blocked,setItem:blocked,removeItem:blocked};
  const book=write(empty(),"id","message");
  assert.equal(readComposers(store,account).entries.size,0);
  assert.equal(persistComposers(store,book,"id"),false);
  assert.equal(write(book,"id","next").entries.get("id").text,"next");
});

test("Work handoff only moves the expected text into an unoccupied destination",()=>{
  const book=write(empty(),"chat","analyze");
  assert.equal(transferDraft(book,account,"chat","work","old"),book);
  const pending=changeDraft(book,account,"chat",d=>({...d,needsFiles:true}));
  assert.equal(transferDraft(pending,account,"chat","work","analyze"),pending);
  const occupied=write(book,"work","already here");
  assert.equal(transferDraft(occupied,account,"chat","work","analyze"),occupied);
  const moved=transferDraft(book,account,"chat","work","analyze");
  assert.deepEqual([...moved.entries],[["work",{text:"analyze"}]]);
  assert.ok(book.entries.has("chat"));
});

test("only an unsynced introductory shell with an existing draft survives a complete remote read",()=>{
  const {entries}=write(empty(),"start","unsent");
  const chat={id:"start",messages:[{id:"intro",role:"assistant"}]};
  assert.ok(retainUnsentShell(chat,entries));
  for(const override of [{id:"other"},{cloudVersion:0},{localReason:"conflict"},
    {messages:[{id:"intro",role:"user"}]},{messages:[{id:"answer",role:"assistant"}]}]){
    assert.ok(!retainUnsentShell({...chat,...override},entries));
  }
});
