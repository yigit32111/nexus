import test from "node:test";
import assert from "node:assert/strict";
import {rankKnowledge} from "../lib/core/knowledge-ranker.ts";

// Synthetic corpus. Evaluate retrieval alone, without provider calls or user documents.
const corpus=[
 ["solar","Güneş panelleri elektrik üretir. Dönüştürücü gerilimi dengeler."],
 ["plants","Fotosentez sırasında klorofil ışığı soğurur."],
 ["plan","Proje arşivi. ".repeat(380)+"Kuzey kulesi teslim tarihi 19 Haziran."],
 ["archive","Kuzey istasyonu raporu 22 Nisan tarihinde arşivlendi."],
 ["water","Su döngüsü buharlaşma ve yoğuşma süreçlerini içerir."],
 ["math","Dik üçgen hipotenüs uzunluğu Pisagor bağıntısıyla bulunur."],
 ["code","Python sözlükleri anahtar ve değer çiftlerini saklar."],
 ["maps","Harita ölçeği gerçek uzaklığın hesaplanmasını sağlar."],
 ["light","Işık hızı boşlukta sabittir."],
 ["wind","Rüzgâr türbinleri elektrik üretir."],
].map(([id,content])=>({id,content,fileName:id+".txt"}));
const queries=[
 ["GÜNEŞ PANELLERİ","solar","gerilimi"],
 ["fotosentezz","plants","klorofil"],
 ["Kuzey kulesi teslim tarihi","plan","19 Haziran"],
 ["Kuzey istasyonu","archive","22 Nisan"],
 ["buharlaşma","water","yoğuşma"],
 ["hipotenüs","math","Pisagor"],
 ["python sözlükleri","code","anahtar"],
 ["harita ölçeği","maps","uzaklığın"],
 ["ışık hızı","light","boşlukta"],
 ["rüzgar türbinleri","wind","elektrik"],
];

test("Turkish retrieval recall@5, top passage evidence and absent topics",t=>{
 let hits=0,first=0;
 for(const [query,id,evidence] of queries){
   const results=rankKnowledge(query,corpus,5);
   const relevant=row=>row.docId===id&&row.content.includes(evidence);
   if(results.some(relevant))hits++;
   if(results.length&&relevant(results[0]))first++;
 }
 const missing=["kuantum dolanıklığı","saksafon","göktaşı"];
 const empty=missing.filter(q=>!rankKnowledge(q,corpus,5).length).length;
 t.diagnostic(JSON.stringify({recallAt5:hits/queries.length,topEvidence:first/queries.length,empty:empty/missing.length}));
 assert.ok(hits/queries.length>=.9);
 assert.ok(first/queries.length>=.9);
 assert.equal(empty,missing.length);
});
