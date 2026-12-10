import test from "node:test";
import assert from "node:assert/strict";
import {evidenceSentences,boundedEvidencePrefix} from "../lib/core/evidence-boundaries.ts";
import {compressEvidence} from "../lib/core/research-intelligence.ts";
test("decimal, version and domain punctuation stays within the original passage",()=>{
 const text="Yıllık oran %29.77 olarak açıklandı. Sürüm 7.0.1 yayımlandı. example.com adresi mevcut.";
 assert.deepEqual(evidenceSentences(text),["Yıllık oran %29.77 olarak açıklandı.","Sürüm 7.0.1 yayımlandı.","example.com adresi mevcut."]);
});
test("bounded prefixes cannot present a partial number as a complete one",()=>{
 assert.equal(boundedEvidencePrefix("Oran %29.77 olarak açıklandı",9),"Oran…");
 assert.equal(boundedEvidencePrefix("123456789",5),"");
 assert.equal(boundedEvidencePrefix("exact",5),"exact");
 assert.equal(boundedEvidencePrefix("long",0),"");
});
test("compression preserves original decimal evidence and citation identity under budget",()=>{
 const source={title:"Enflasyon",url:"https://example.com/report",excerpt:"İlgisiz açıklamalar ve başka konular. Enflasyon oranı %29.77 olarak açıklandı. Sonraki bölüm farklı bir konu hakkındadır."};
 const [row]=compressEvidence([source],"Enflasyon oranı nedir?",45);
 assert.equal(row.url,source.url);assert.ok(row.excerpt.length<=45);
 assert.match(row.excerpt,/%29\.77/);assert.ok(source.excerpt.includes(row.excerpt));
});
test("source order and total evidence budget remain bounded",()=>{
 const rows=Array.from({length:3},(_,i)=>({title:"Report "+i,url:"https://example.com/"+i,excerpt:"A long statement about evidence. ".repeat(10)}));
 const result=compressEvidence(rows,"evidence",80);
 assert.deepEqual(result.map(r=>r.url),rows.map(r=>r.url));
 assert.ok(result.reduce((n,r)=>n+(r.excerpt?.length??0),0)<=80);
});
