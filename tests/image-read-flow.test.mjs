import test from "node:test";
import assert from "node:assert/strict";
import {readPrivateImage} from "../lib/providers/image-read-flow.ts";
const a="00000000-0000-4000-8000-000000000001",b="00000000-0000-4000-8000-000000000002",id="00000000-0000-4000-8000-000000000003",otherId="00000000-0000-4000-8000-000000000004";
const bytes=Uint8Array.from([255,216,255,0,255,217]);
const stored={user_id:a,id,state:"stored",bytes:bytes.length};
test("stored image history reads exact bytes in the authenticated account's private path",async()=>{
 const calls=[];
 const ops={findStored:async(account,asset)=>{calls.push(["find",account,asset]);return account===a&&asset===id?stored:null;},download:async(path)=>{calls.push(["download",path]);return new Blob([bytes]);}};
 assert.deepEqual(await readPrivateImage(a,id,ops),bytes);
 assert.deepEqual(calls,[["find",a,id],["download",a+"/"+id+".jpg"]]);
 calls.length=0;
 assert.equal(await readPrivateImage(b,id,ops),null);
 assert.deepEqual(calls,[["find",b,id]]);
 calls.length=0;
 assert.equal(await readPrivateImage(a,"https://example.test/a.jpg",ops),null);
 assert.deepEqual(calls,[]);
});
test("foreign, mismatched, non-committed and invalid rows cannot download despite an adapter mistake",async()=>{
 for(const row of [null,{...stored,user_id:b},{...stored,id:otherId},{...stored,state:"reserved"},{...stored,state:"deleting"},{...stored,state:"orphaned"},{...stored,bytes:7340033},{...stored,bytes:"6"}]){
  let downloads=0;
  assert.equal(await readPrivateImage(a,id,{findStored:async()=>row,download:async()=>{downloads++;return new Blob([bytes]);}}),null);
  assert.equal(downloads,0);
 }
});
test("missing, malformed or mismatched objects and transport failure are unavailable without leaking error details",async()=>{
 for(const object of [null,new Blob([bytes.slice(0,5)]),new Blob([Uint8Array.from([1,2,3,4,5,6])])]){
  assert.equal(await readPrivateImage(a,id,{findStored:async()=>stored,download:async()=>object}),null);
 }
 assert.equal(await readPrivateImage(a,id,{findStored:async()=>{throw Error("secret");},download:async()=>null}),null);
 assert.equal(await readPrivateImage(a,id,{findStored:async()=>stored,download:async()=>{throw Error("secret");}}),null);
});
