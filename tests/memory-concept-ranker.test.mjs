import test from "node:test";
import assert from "node:assert/strict";
import {rankCloudMemory} from "../lib/workspace/memory-concept-ranker.ts";
const row=(id,text,category="Profil",approved=true)=>({id,text,category,approved,createdAt:1});
const records=[row("a","Tekvando yapıyorum."),row("b","Tenis oynuyorum."),row("c","Adım Deniz."),row("d","28 yaşındayım."),row("e","Telefonum iPhone.", "Tercih"),row("f","Kahve içiyorum.","Diğer",false)];
test("Turkish inflections, accents and explicit English aliases match the intended records",()=>{
 for(const q of ["Adım ne?","Ismimi hatirliyor musun?","What is my name?"])assert.match(rankCloudMemory(records,q),/Adım Deniz/);
 for(const q of ["Yaşım kaç?","How old am I?"])assert.match(rankCloudMemory(records,q),/28 yaşındayım/);
 assert.match(rankCloudMemory(records,"Taekwondo"),/Tekvando/);
 assert.match(rankCloudMemory(records,"telefon"),/iPhone/);
});
test("specific sport queries do not retrieve unrelated sport records",()=>{
 const result=rankCloudMemory(records,"tennis");
 assert.match(result,/Tenis/);assert.doesNotMatch(result,/Tekvando/);
 const generic=rankCloudMemory(records,"Hangi sporu yapıyorum?");
 assert.match(generic,/Tekvando/);assert.match(generic,/Tenis/);
 assert.equal(rankCloudMemory(records,"basketbol"),"");
});
test("unapproved data, unrelated queries and broad conversational words are excluded",()=>{
 for(const q of ["Kahve","Fotosentez nedir?","Selam","Ne seviyorum?","Yaşam nasıl oluştu?"])assert.equal(rankCloudMemory(records,q),"",q);
});
test("normalization deduplicates and output remains bounded to eight complete records",()=>{
 const many=Array.from({length:100},(_,i)=>row(String(i),"Projem "+i+" "+"x".repeat(210),"Proje"));
 const result=rankCloudMemory(many,"Projem");
 assert.equal(result.split("\n").length,8);assert.ok(result.length<=3000);
 assert.equal(rankCloudMemory([row("1","Adım Deniz"),row("2","Adim Deniz")],"isim").split("\n").length,1);
});

test("UTF-8 memory context is bounded for every thinking mode and never clips a record",()=>{
 const rows=[row("long","Proje "+"界".repeat(225),"Proje"),row("short","Proje teslim planı","Proje")];
 assert.equal(rankCloudMemory(rows,"proje",80),"• [Proje] Proje teslim planı");
 for(const budget of [100,1400,2200,9999]){
  const many=Array.from({length:12},(_,i)=>row(String(i),"Proje "+i+" "+"界".repeat(225),"Proje"));
  const text=rankCloudMemory(many,"proje",budget);
  assert.ok(new TextEncoder().encode(text).length<=Math.min(budget,2200));
  for(const line of text.split("\n").filter(Boolean))assert.ok(many.some(r=>line==="• [Proje] "+r.text));
 }
 assert.equal(rankCloudMemory(rows,"proje",0),"");
});


test("specific sport remains selective even with broad category words",()=>{
 for(const q of ["Tenis sporu", "Hangi tenis sporunu yapıyorum?", "Tennis sport"]){
  const result=rankCloudMemory(records,q);
  assert.match(result,/Tenis/);
  assert.doesNotMatch(result,/Tekvando/);
 }
 assert.equal(rankCloudMemory(records,"Basketbol sporu"),"");
 const both=rankCloudMemory(records,"Tenis ve tekvando sporları");
 assert.match(both,/Tenis/);assert.match(both,/Tekvando/);
});
test("aliases do not outweigh an additional independently matching concept",()=>{
 const rows=[row("1","Tekvando taekwondo antrenmanı."),row("2","Tekvando proje planı.","Proje")];
 const result=rankCloudMemory(rows,"Tekvando taekwondo proje");
 assert.equal(result.split("\n")[0],"• [Proje] Tekvando proje planı.");
});
test("generic sport recall and approval boundaries remain intact",()=>{
 const rows=[...records,row("g","Basketbol sporu oynuyorum.","Profil",false)];
 const generic=rankCloudMemory(rows,"Hangi sporu yapıyorum?");
 assert.match(generic,/Tekvando/);assert.match(generic,/Tenis/);
 assert.doesNotMatch(generic,/Basketbol/);
 assert.equal(rankCloudMemory(rows,"Basketbol sport"),"");
});

test("possessive and accusative inflections retrieve the intended approved memory",()=>{
 const items=[row("p","Nexus projem üzerinde çalışıyorum.","Proje"),row("g","Hedefim Almanca öğrenmek.","Hedef"),row("c","Bilgisayarım Windows.","Tercih")];
 assert.match(rankCloudMemory(items,"Projemi hatırlıyor musun?"),/Nexus/);
 assert.match(rankCloudMemory(items,"Hedefimi hatırlıyor musun?"),/Almanca/);
 assert.match(rankCloudMemory(items,"Bilgisayarımı hatırlıyor musun?"),/Windows/);
});
test("explicit project references do not pull unrelated projects or partial identifiers",()=>{
 const items=[row("1","Proje AB-729 tamamlandı.","Proje"),row("2","Proje AB-7291 bekliyor.","Proje"),row("3","Proje Orion Core geliştiriliyor.","Proje"),row("4","Proje Orion CoreX geliştiriliyor.","Proje"),row("5","Proje XX-729 gizli.","Proje",false)];
 const exact=rankCloudMemory(items,"AB-729 projemi hatırlıyor musun?");
 assert.match(exact,/AB-729 tamamlandı/);
 assert.doesNotMatch(exact,/7291|Orion/);
 assert.equal(rankCloudMemory(items,"XX-729 projesi"),"");
 const quoted=rankCloudMemory(items,'“Orion Core” projem neydi?');
 assert.match(quoted,/Orion Core geliştiriliyor/);
 assert.doesNotMatch(quoted,/CoreX|AB-729/);
 assert.equal(rankCloudMemory(items,'"Missing Project" projem'),"");
 assert.ok(rankCloudMemory(items,"Projem").includes("AB-7291"));
});

test("short and underscore project identifiers match only complete approved identifiers",()=>{
 const items=[row("a","Proje OR-7 tamamlandı.","Proje"),row("b","Proje OR-7-A bekliyor.","Proje"),row("c","Proje NX_42 hazır.","Proje"),row("d","Proje NX_420 bekliyor.","Proje"),row("e","Proje OR-8 gizli.","Proje",false)];
 assert.match(rankCloudMemory(items,"OR-7"),/OR-7 tamamlandı/);
 assert.doesNotMatch(rankCloudMemory(items,"OR-7"),/OR-7-A/);
 assert.match(rankCloudMemory(items,"NX_42"),/NX_42 hazır/);
 assert.doesNotMatch(rankCloudMemory(items,"NX_42"),/NX_420/);
 assert.equal(rankCloudMemory(items,"OR-8"),"");
 assert.equal(rankCloudMemory(items,"NX_99 projem"),"");
 const both=rankCloudMemory(items,"OR-7 ve NX_42");
 assert.match(both,/OR-7 tamamlandı/);assert.match(both,/NX_42 hazır/);
});
