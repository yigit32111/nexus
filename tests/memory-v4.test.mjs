import test from "node:test";
import assert from "node:assert/strict";
import {relevantMemory, recallChats} from "../lib/workspace/intelligence.ts";

const profile = "• [Diğer] Adım Deniz, kısa ve net olmanı isterim, 28 yaşındayım, tenis yapıyorum.";
const unrelated = "• [Diğer] Kahveyi sütlü içerim.";
const memory = profile + "\n" + unrelated;

test("Turkish age inflections retrieve compound approved record", () => {
  for (const query of ["Yaşım kaç?", "Kaç yaşındayım?", "Yaşımı hatırlıyor musun?", "How old am I?"]) {
    assert.equal(relevantMemory(memory, query), profile, query);
  }
});
test("name and sport questions find existing mixed-category profile", () => {
  for (const query of ["Adım ne?", "İsmimi hatırlıyor musun?", "Hangi sporu yapıyorum?"]) {
    assert.equal(relevantMemory(memory, query), profile, query);
  }
});
test("profile overview includes relevant records but not unrelated notes", () => {
  assert.equal(relevantMemory(memory, "Benim hakkımda ne biliyorsun?"), profile);
});
test("greetings and unrelated questions do not send profile", () => {
  for (const query of ["Selam", "Fotosentez nedir?", "Yaşam nasıl oluştu?"]) {
    assert.equal(relevantMemory(memory, query), "", query);
  }
});
test("duplicates and memory output are bounded", () => {
  assert.equal(relevantMemory(profile+"\n"+profile,"Yaşım kaç?"),profile);
  const many = Array.from({length:100},(_,i)=>"• [Profil] Yaşım "+i+" "+("x".repeat(400))).join("\n");
  assert.ok(relevantMemory(many,"Yaşım kaç?").length<=3000);
});
test("recall is restricted to user messages within the current project", () => {
  const rows = [
    {id:"current",project_id:null,messages:[{role:"user",content:"99 yaşındayım"}]},
    {id:"other",project_id:"other-project",messages:[{role:"user",content:"88 yaşındayım"}]},
    {id:"safe",project_id:null,title:"Profil",messages:[{role:"assistant",content:"77 yaşındasın"},{role:"user",content:"28 yaşındayım"}]},
  ];
  assert.equal(recallChats(rows,"Yaşım kaç?","current",null),"Profil: 28 yaşındayım");
});
