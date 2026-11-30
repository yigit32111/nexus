import test from "node:test";
import assert from "node:assert/strict";
import {rankKnowledge} from "../lib/core/knowledge-ranker.ts";

test("Turkish case, accents and plural suffixes match relevant passages",()=>{
 const chunks=[{fileName:"diger.txt",content:"Müzik ve sanat tarihi."},{fileName:"fizik.txt",content:"Güneş enerjisi ve elektrik üretimi."}];
 const out=rankKnowledge("GÜNEŞ ENERJİLERİ",chunks);
 assert.equal(out[0].fileName,"fizik.txt");
});
test("typo matching ranks exact evidence first and rejects unrelated documents",()=>{
 const docs=[{fileName:"typo.txt",content:"Fotosentezz ışık enerjisini kullanır."},{fileName:"exact.txt",content:"Fotosentez bitkilerde gerçekleşir."},{fileName:"other.txt",content:"Ekonomi ve enflasyon verileri."}];
 const out=rankKnowledge("fotosentez",docs);
 assert.equal(out[0].fileName,"exact.txt");
 assert.ok(out.some(x=>x.fileName==="typo.txt"));
 assert.ok(!out.some(x=>x.fileName==="other.txt"));
});
test("exact phrase beats scattered terms and late relevant passages are retrieved",()=>{
 const docs=[{fileName:"scattered.txt",content:"Model seçimi için farklı token türleri ve fiyatlandırma."},{fileName:"exact.txt",content:"Arka plan bilgisi. ".repeat(350)+"Model token fiyatlandırma ve maliyet kontrolü."}];
 const out=rankKnowledge("model token fiyatlandırma",docs);
 assert.equal(out[0].fileName,"exact.txt");
 assert.match(out[0].content,/Model token fiyatlandırma/);
 assert.ok(out[0].content.length<=1500);
});
test("limits, duplicate suppression and empty query remain enforced",()=>{
 const docs=Array.from({length:12},(_,i)=>({fileName:"same.txt",content:"Nexus model yönetimi belge numarası "+i}));
 const out=rankKnowledge("model yönetimi",docs,100);
 assert.ok(out.length<=2);
 assert.deepEqual(rankKnowledge("nedir",docs),[]);
 assert.deepEqual(rankKnowledge("zebra",docs),[]);
 assert.equal(rankKnowledge("model",[docs[0],docs[0]]).length,1);
});
