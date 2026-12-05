import test from "node:test";
import assert from "node:assert/strict";
import {addMemoryRecord,MEMORY_RECORD_LIMIT,memoryConflicts,approveMemoryRecord,editMemoryRecord} from "../lib/workspace/memory-records.ts";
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

const profile=(id,text,approved=true)=>({...record(id,text,approved),category:"Profil"});
test("conflicting profile suggestions stay pending until reviewed",()=>{
 const saved=profile("old","Adım Deniz"),suggestion=profile("new","Adım Ece",false);
 const rows=addMemoryRecord([saved],suggestion);
 assert.deepEqual(memoryConflicts(rows,suggestion),[saved]);
 assert.equal(approveMemoryRecord(rows,"new"),rows);
 assert.equal(addMemoryRecord([saved],{...suggestion,approved:true})[0],saved);
 const remaining=rows.filter(item=>item.id!=="old");
 assert.equal(approveMemoryRecord(remaining,"new")[0].approved,true);
});
test("age conflicts are detected but multiple sports are not treated as contradictions",()=>{
 const rows=[profile("age","28 yaşındayım"),profile("sport","Tenis sporu yapıyorum")];
 assert.equal(memoryConflicts(rows,profile("new","29 yaşındayım")).length,1);
 assert.equal(memoryConflicts(rows,profile("new","028 yaşındayım")).length,0);
 assert.equal(memoryConflicts(rows,profile("new","Yüzme sporu yapıyorum")).length,0);
});
test("approved edits cannot introduce conflicts or exact duplicates",()=>{
 const rows=[profile("a","Adım Deniz"),profile("b","28 yaşındayım"),record("c","Kısa yanıt",true)];
 assert.equal(editMemoryRecord(rows,"b","Adım Ece"),rows);
 assert.equal(editMemoryRecord(rows,"b","Kısa yanıt"),rows);
 assert.equal(editMemoryRecord(rows,"b","29 yaşındayım")[1].text,"29 yaşındayım");
});
test("compound and non-profile memories are not automatically classified",()=>{
 const rows=[profile("old","Adım Deniz"),profile("age","28 yaşındayım")];
 assert.deepEqual(memoryConflicts(rows,profile("new","Adım Ece, tenis oynuyorum")),[]);
 assert.deepEqual(memoryConflicts(rows,record("new","Adım Ece",true)),[]);
});

test("explicit name and age field variants detect conflicts without guessing compound records",()=>{
 const rows=[profile("a","Adım Deniz"),profile("b","28 yaşındayım")];
 for(const value of ["Adım:Ece","Adim = Ece","İsmim Ece","Benim ismim Ece"])assert.equal(memoryConflicts(rows,profile("n",value)).length,1,value);
 for(const value of ["Yaşım:29","Yasim = 29","29 yasindayim","Benim yaşım 29"])assert.equal(memoryConflicts(rows,profile("n",value)).length,1,value);
 assert.equal(memoryConflicts(rows,profile("n","İsmim:Deniz")).length,0);
 assert.equal(memoryConflicts(rows,profile("n","Yaşım:028")).length,0);
 assert.equal(memoryConflicts(rows,profile("n","Yaşım:29, öğrenciyim")).length,0);
 const pending=addMemoryRecord(rows,profile("n","Adım:Ece",false));
 assert.equal(approveMemoryRecord(pending,"n"),pending);
});
