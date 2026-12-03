import test from "node:test";
import assert from "node:assert/strict";
import {addMemoryRecord,MEMORY_RECORD_LIMIT} from "../lib/workspace/memory-records.ts";
const record=(id,text,approved=false)=>({id,text,approved,category:"Diğer",createdAt:1});
test("automatic suggestions cannot evict saved memory at capacity",()=>{
 const rows=Array.from({length:MEMORY_RECORD_LIMIT},(_,i)=>record(String(i),"Fixture "+i,true));
 assert.equal(addMemoryRecord(rows,record("new","New suggestion")),rows);
 assert.equal(addMemoryRecord(rows,record("manual","New approved",true)),rows);
});
test("manual save promotes a matching pending suggestion without duplication",()=>{
 const rows=[record("old","Kısa yanıt",false)];
 const result=addMemoryRecord(rows,record("new","  Kısa   yanıt  ",true));
 assert.equal(result.length,1);assert.equal(result[0].id,"old");assert.equal(result[0].approved,true);
 assert.equal(rows[0].approved,false);
});
test("automatic duplicate never downgrades approved memory",()=>{
 const rows=[record("old","Proje NEXUS",true)];
 assert.equal(addMemoryRecord(rows,record("new","proje nexus")),rows);
});
test("new records have bounded normalized text",()=>{
 const rows=addMemoryRecord([],record("one","  "+ "a".repeat(300),true));
 assert.equal(rows[0].text.length,240);
 assert.deepEqual(addMemoryRecord([],record("empty","   ")),[]);
});
