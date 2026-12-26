import {chatPipelineSource} from "./chat-pipeline-source.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {compactHistory} from "../lib/core/smart-context.ts";
const long=()=>Array.from({length:32},(_,i)=>({role:i%2?"user":"assistant",content:i===3?"Veritabanı performansında indeks kullanımı önemlidir. "+"x".repeat(3500):i===31?"Veritabanı performansını artırmanın yolları nelerdir?":("Konu "+i+" ").repeat(400)}));
const opts={enabled:true,hasAttachments:false,query:"Veritabanı performansını artırmanın yolları nelerdir?"};
test("long active history shrinks and preserves the newest twelve messages verbatim",()=>{
 const original=long(),snapshot=JSON.stringify(original),r=compactHistory(original,opts);
 assert.equal(r.compacted,true);
 assert.deepEqual(r.messages.slice(-12),original.slice(-12));
 assert.equal(JSON.stringify(original),snapshot);
 assert.ok(r.savedChars>0);
 assert.equal(r.savedChars,snapshot.length-JSON.stringify(r.messages).length);
 assert.match(r.reference,/Veritabanı performansında/);
 assert.ok(r.reference.length<=2200);
 assert.equal(r.messages.at(-1).content,original.at(-1).content);
});
test("short, disabled, attached, exact or ambiguous followups retain original context",()=>{
 const m=long();
 for(const opt of [{...opts,enabled:false},{...opts,hasAttachments:true},{...opts,query:"Devam"},{...opts,query:"Önceki kodu birebir tekrar yaz"},{...opts,query:"Bu kaynak belgeyi incele"},{...opts,query:"What was the exact previous answer?"}]){
  const r=compactHistory(m,opt);assert.equal(r.compacted,false);assert.deepEqual(r.messages,m);
 }
 assert.deepEqual(compactHistory(m.slice(-12),opts).messages,m.slice(-12));
});
test("assistant-ending history is not modified; giant recent messages stay intact",()=>{
 const m=long();m.at(-1).role="assistant";
 assert.equal(compactHistory(m,opts).compacted,false);
 m.at(-1).role="user";m[29].content="İ".repeat(24000);
 const r=compactHistory(m,opts);assert.deepEqual(r.messages.slice(-12),m.slice(-12));
});
test("no relevance means no fabricated memory or external lookup",()=>{
 const m=long().map((m,i)=>({...m,content:i===31?m.content:"x".repeat(3000)}));
 const r=compactHistory(m,opts);assert.equal(r.reference,"");assert.equal(r.compacted,true);assert.ok(r.savedChars>0);
});
test("route compacts before attachment insertion and token accounting, preferences opt-out preserved",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const route=chatPipelineSource();
 assert.match(route,/enabled:preferences.smartContext!==false,hasAttachments:attachments.length>0/);
 assert.ok(route.indexOf("const compact=compactHistory")<route.indexOf("if (extractedTexts.length)"));
 assert.ok(route.indexOf("const compact=compactHistory")<route.indexOf("const promptTokensEst"));
 assert.match(route,/freeOnly: !paidChoice/);
 assert.match(read("lib/chat/chat-request.ts"),/smartContext: prefs.smartContext !== false/);
 assert.match(read("components/MemorySettings.tsx"),/checked=\{prefs.smartContext !== false\}/);
});


test("history matching uses complete normalized terms and restricted suffixes",()=>{
 const m=long().map((x,i)=>({...x,content:i===31?"Bellek ve sensör hakkında açıklama yap":i===3?"BELLEKLER ve SENSÖRÜN çalışma biçimi. "+"x".repeat(3000):i===5?"belleksizlesmis multisensorial "+"x".repeat(3000):"x".repeat(3000)}));
 const result=compactHistory(m,{...opts,query:m.at(-1).content});
 assert.equal(result.compacted,true);
 assert.match(result.reference,/BELLEKLER ve SENSÖRÜN/);
 assert.doesNotMatch(result.reference,/belleksizlesmis/);
 assert.deepEqual(result.messages.slice(-12),m.slice(-12));
});
test("explicit references to earlier list items retain the complete available history",()=>{
 const m=long();
 for(const query of ["İkinci seçeneği ayrıntılı açıkla lütfen","Üçüncü örneği ayrıntılı şekilde anlat","Bu listedeki avantajları değerlendir","Explain the third option more clearly","As we discussed, give more detail"]){
  const result=compactHistory(m,{...opts,query});
  assert.equal(result.compacted,false,query);
  assert.deepEqual(result.messages,m);
 }
});

test("historical decisions and numbered references keep available context",()=>{
 const m=long();
 for(const query of ["Daha önce belirlediğimiz hedefleri değerlendir","En başta verdiğim bilgileri kullanarak açıkla","Kararlaştırdığımız planı ayrıntılı değerlendir","Madde 3 için daha kapsamlı öneriler ver","What did we agree to implement?","Explain what we decided last time"]){
  const r=compactHistory(m,{...opts,query});
  assert.equal(r.compacted,false,query);
  assert.deepEqual(r.messages,m);
 }
});
test("compaction keeps the user question paired with the first retained assistant answer",()=>{
 const m=long().map((x,i)=>({...x,role:i%2?"assistant":"user"}));
 m.at(-1).role="user";
 m[19].content="Question "+"x".repeat(5000);
 m[20].role="assistant";m[19].role="user";
 const r=compactHistory(m,{...opts,thinkingMode:"fast"});
 assert.equal(r.compacted,true);
 const original=r.messages.filter(x=>m.includes(x));
 const start=m.indexOf(original[0]);
 assert.ok(start>=0);
 assert.ok(start===0||!(m[start].role==="assistant"&&m[start-1].role==="user"));
 assert.deepEqual(original,m.slice(start));
});
test("excerpts never split an emoji surrogate pair at either boundary",()=>{
 const m=long().map((x,i)=>({...x,content:i===3?"x".repeat(20)+"😀"+" ".repeat(89)+"veritabanı performansında "+"x".repeat(400):x.content}));
 const r=compactHistory(m,opts);
 assert.ok(r.reference.includes("veritabanı"));
 for(const row of JSON.parse(r.reference)){
  assert.doesNotMatch(row.excerpt,/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/);
 }
});

test("exact term outranks earlier suffix matches, retaining first exact occurrence",()=>{
 const m=long().map((x,i)=>({...x,content:i===31?"Bellek sensör performansı hakkında açıklama yap":i===3?"bellekler "+"x".repeat(450)+" bellek EXACT_FIRST "+"x".repeat(450)+" bellek EXACT_SECOND "+"x".repeat(3500):"x".repeat(3500)}));
 const r=compactHistory(m,{...opts,query:m.at(-1).content});
 assert.equal(r.compacted,true);
 assert.match(r.reference,/EXACT_FIRST/);
 assert.doesNotMatch(r.reference,/EXACT_SECOND|bellekler/);
});
test("suffix-only term matching retains the first normalized occurrence",()=>{
 const m=long().map((x,i)=>({...x,content:i===31?"Bellek sensör performansı hakkında açıklama yap":i===3?"BELLEKLER FIRST_SUFFIX "+"x".repeat(450)+" belleklerin SECOND_SUFFIX "+"x".repeat(3500):"x".repeat(3500)}));
 const r=compactHistory(m,{...opts,query:m.at(-1).content});
 assert.equal(r.compacted,true);
 assert.match(r.reference,/FIRST_SUFFIX/);
 assert.doesNotMatch(r.reference,/SECOND_SUFFIX/);
});
