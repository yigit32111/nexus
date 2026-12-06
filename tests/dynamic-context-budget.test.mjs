import test from "node:test";
import assert from "node:assert/strict";
import {contextBudget,utf8Bytes} from "../lib/core/context-budget.ts";
import {compactHistory} from "../lib/core/smart-context.ts";
import {sanitizeMetrics} from "../lib/core/response-metrics.ts";
import {compressEvidence} from "../lib/core/research-intelligence.ts";

const query="Veritabanı performansını artırmanın yolları nelerdir?";
const history=()=>Array.from({length:32},(_,i)=>({role:i%2?"user":"assistant",content:i===31?query:("Veritabanı performansı indeks ve sorgu optimizasyonu "+i+" ").repeat(18)}));
const opts={enabled:true,hasAttachments:false,query};
test("thinking profiles use ordered soft budgets and balanced default",()=>{
 assert.deepEqual(contextBudget(undefined),contextBudget("balanced"));
 assert.ok(contextBudget("fast").recentBytes<contextBudget("balanced").recentBytes);
 assert.ok(contextBudget("balanced").recentBytes<contextBudget("deep").recentBytes);
 assert.equal(utf8Bytes("şü"),4);
});
test("profile compaction preserves latest twelve turns and measures real bytes",()=>{
 const original=history(),before=JSON.stringify(original);
 const fast=compactHistory(original,{...opts,thinkingMode:"fast"});
 const balanced=compactHistory(original,{...opts,thinkingMode:"balanced"});
 const deep=compactHistory(original,{...opts,thinkingMode:"deep"});
 assert.ok(fast.savedBytes>0);
 assert.ok(fast.savedBytes>=balanced.savedBytes);
 assert.ok(balanced.savedBytes>=deep.savedBytes);
 for(const r of [fast,balanced,deep]){
  assert.deepEqual(r.messages.slice(-12),original.slice(-12));
  assert.equal(r.savedBytes,utf8Bytes(before)-utf8Bytes(JSON.stringify(r.messages)));
 }
 assert.equal(JSON.stringify(original),before);
});
test("fast mode cannot override explicit history preservation or attachments",()=>{
 const original=history();
 for(const extra of [{enabled:false},{hasAttachments:true},{query:"Önceki metni aynen yaz"},{query:"Devam"}]){
  const r=compactHistory(original,{...opts,thinkingMode:"fast",...extra});
  assert.deepEqual(r.messages,original);assert.equal(r.savedBytes,0);
 }
});
test("evidence budgets preserve source order and metadata",()=>{
 const sources=Array.from({length:6},(_,i)=>({title:"Kaynak "+i,url:"https://example"+i+".com/article",excerpt:"Veritabanı performansı için indeks kullanılır. ".repeat(20)}));
 const fast=compressEvidence(sources,query,contextBudget("fast").evidenceChars);
 assert.deepEqual(fast.map(s=>s.url),sources.map(s=>s.url));
 assert.ok(fast.reduce((n,s)=>n+(s.excerpt?.length??0),0)<=2400);
});
test("history savings metrics reject invalid values",()=>{
 assert.equal(sanitizeMetrics({promptTokens:10,completionTokens:5,historySavedBytes:1234})?.historySavedBytes,1234);
 assert.equal(sanitizeMetrics({promptTokens:10,completionTokens:5,historySavedBytes:-1})?.historySavedBytes,undefined);
});

test("ineligible histories bypass JSON serialization entirely",()=>{
 const original=history().map(m=>({...m,toJSON(){throw new Error("unexpected serialization");}}));
 for(const extra of [{enabled:false},{hasAttachments:true},{query:"Devam"},{query:"önceki metni aynen yaz"}]){
  const result=compactHistory(original,{...opts,...extra});
  assert.equal(result.compacted,false);
  assert.equal(result.savedChars,0);
  assert.equal(result.savedBytes,0);
  assert.deepEqual(result.messages,original);
 }
 assert.equal(compactHistory(original.slice(-4),opts).compacted,false);
});
test("history compaction reports exact UTF-8 and UTF-16 savings for multilingual content",()=>{
 const original=history().map(m=>({...m,content:m.content+" 日本語 🧪 şğü".repeat(120)}));
 const result=compactHistory(original,{...opts,thinkingMode:"fast"});
 assert.equal(result.compacted,true);
 assert.deepEqual(result.messages.slice(-12),original.slice(-12));
 const before=JSON.stringify(original),after=JSON.stringify(result.messages);
 assert.equal(result.savedChars,before.length-after.length);
 assert.equal(result.savedBytes,new TextEncoder().encode(before).byteLength-new TextEncoder().encode(after).byteLength);
});
