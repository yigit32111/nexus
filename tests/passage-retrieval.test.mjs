import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {passageScope,splitPassages,orderMissing,rankPassageHits,MAX_PASSAGES,PASSAGE_PROFILE} from "../lib/core/passage-retrieval.ts";
import {sanitizeKnowledgeMetrics,newKnowledgeMetrics} from "../lib/core/knowledge-metrics.ts";
const doc=(id,content)=>({id,fileName:id+".txt",content});
const hit=(p,similarity)=>({doc_id:p.id,content_hash:p.hash,similarity});
const docs=[doc("budget","ORION şirketi İzmir'dedir. Şirketin yıllık araştırma bütçesi 17 milyon TL'dir. Yönetici Deniz Kaya'dır."),doc("travel","Tren Ankara garından kalkar. Biletler internetten alınabilir.")];
test("short documents are indexed as independent sentences with original source context",()=>{
 const scope=passageScope(docs);
 assert.equal(scope.length,5);
 const budget=scope.find(p=>p.content.includes("17 milyon"));
 assert.ok(budget);assert.ok(budget.context.includes("ORION"));assert.ok(!budget.content.includes("Tren"));
 assert.equal(passageScope(docs).find(p=>p.content===budget.content).hash,budget.hash);
 assert.notEqual(passageScope([doc("budget",docs[0].content+" Yeni bilgi.")]).find(p=>p.content===budget.content).hash,budget.hash);
 assert.notEqual(passageScope([doc("other",docs[0].content)]).find(p=>p.content===budget.content).hash,budget.hash);
});
test("long content is bounded, overlapping, and fair between documents",()=>{
 const text="a".repeat(1000);
 const chunks=splitPassages(text);
 assert.equal(chunks.length,3);assert.ok(chunks.every(p=>p.content.length<=500&&p.context.length<=1500));
 const scope=passageScope(Array.from({length:120},(_,i)=>doc(String(i),"A sentence. Another sentence.")));
 assert.equal(scope.length,MAX_PASSAGES);assert.equal(new Set(scope.map(p=>p.id)).size,120);
});
test("missing index scheduling prioritizes lexical hits and progresses without new calls for indexed passages",()=>{
 const scope=passageScope(docs);
 const chosen=orderMissing("araştırma bütçesi",scope,new Set());
 assert.match(chosen[0].content,/17 milyon/);
 assert.equal(orderMissing("araştırma bütçesi",scope,new Set(scope.map(p=>p.hash))).length,0);
 const large=passageScope([doc("big",Array.from({length:40},(_,i)=>"Sample sentence "+i+".").join(" "))]);
 const first=orderMissing("sample",large,new Set());assert.equal(first.length,8);
 const next=orderMissing("sample",large,new Set(first.map(p=>p.hash)));assert.ok(next.every(p=>!first.some(q=>q.hash===p.hash)));
});
test("recorded initial scores: weak positive accepted, unrelated negative rejected",()=>{
 const scope=passageScope(docs),p=scope.find(x=>x.content.includes("17 milyon")),other=scope.find(x=>x.id==="travel");
 const relevant=rankPassageHits("Bilimsel geliştirme faaliyetlerine senelik ne kadar kaynak ayrılıyor?",[hit(p,0.2449),hit(other,0.17)],scope);
 assert.equal(relevant.accepted[0].doc.hash,p.hash);assert.equal(relevant.diagnostics.weakAccepted,1);
 assert.equal(rankPassageHits("Jüpiter gezegeninin kaç uydusu vardır?",[hit(p,0.1982),hit(other,0.18)],scope).accepted.length,0);
 assert.equal(rankPassageHits("Belirsiz soru",[hit(p,0.2449),hit(other,0.24)],scope).accepted.length,0);
 const direct=rankPassageHits("araştırma bütçesi",[hit(p,0.4126),hit(other,0.39)],scope);
 assert.equal(direct.accepted[0].doc.hash,p.hash);assert.equal(direct.diagnostics.lexicalSupported,1);
});
test("never accept stale, foreign, duplicate, malformed or nonfinite hits",()=>{
 const scope=passageScope(docs),p=scope[0];
 const result=rankPassageHits("ORION",[hit(p,0.8),hit(p,0.9),{...hit(p,0.99),doc_id:"foreign"},{...hit(p,0.99),content_hash:"stale"},null,hit(scope[1],NaN)],scope);
 assert.equal(result.accepted.length,1);assert.equal(result.diagnostics.rejectedScope,1);assert.equal(result.diagnostics.rejectedVersion,1);assert.equal(result.diagnostics.rejectedInvalid,3);assert.equal(result.diagnostics.rawBestSimilarity,0.8);
});
test("metrics count multiple passages per record and retain provisional score safely",()=>{
 const m={...newKnowledgeMetrics(1),mode:"vector",vectorStatus:"used",selected:1,selectedVectors:1,vectorMatches:2,passagesScanned:5,indexedBefore:5,indexWritten:0,bestSimilarity:0.2449,rpcRows:3,rejectedScope:0,rejectedVersion:0,rejectedInvalid:0,rejectedLowScore:1,rawBestSimilarity:0.2449,vectorThreshold:0.45,weakThreshold:0.22,lexicalThreshold:0.30,weakAccepted:1,lexicalSupported:1};
 const out=sanitizeKnowledgeMetrics(m);assert.equal(out.passagesScanned,5);assert.equal(out.vectorMatches,2);assert.equal(out.indexedBefore,5);assert.equal(out.bestSimilarity,0.2449);assert.equal(out.weakAccepted,1);
});

test("bounded passage selection matches legacy round-robin identities exactly",()=>{
 const hash=s=>createHash("sha256").update(s).digest("hex");
 const legacy=input=>{
  const groups=input.slice(0,120).map(d=>splitPassages(d.content).map((p,index)=>({id:d.id,fileName:d.fileName,...p,index,hash:hash(JSON.stringify([PASSAGE_PROFILE,d.id,hash(d.content),index,p.content]))})));
  const result=[];
  for(let i=0;result.length<MAX_PASSAGES&&groups.some(g=>g.length>i);i++){
   for(const group of groups){if(group[i])result.push(group[i]);if(result.length===MAX_PASSAGES)break;}
  }
  return result;
 };
 const long=Array.from({length:90},(_,i)=>"Passage "+i+".").join(" ");
 for(const input of [[],[doc("empty"," "),doc("a",long),doc("b","Short.")],Array.from({length:125},(_,i)=>doc(String(i),i%7===0?"":long)),[doc("tail","x".repeat(12001)+"a")]]){
  assert.deepEqual(passageScope(input),legacy(input));
 }
 const a=passageScope([doc("tail","x".repeat(12001)+"a")]);
 const b=passageScope([doc("tail","x".repeat(12001)+"b")]);
 assert.notEqual(a[0].hash,b[0].hash);
});
