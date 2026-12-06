import test from "node:test";
import assert from "node:assert/strict";
import {rankKnowledge} from "../lib/core/knowledge-ranker.ts";
const doc=(fileName,content)=>({fileName,content});

test("numeric values must match exactly",()=>{
 const rows=[doc("a.txt","The recorded value is 202612."),doc("b.txt","The recorded value is 202613.")];
 assert.deepEqual(rankKnowledge("202612",rows).map(r=>r.fileName),["a.txt"]);
 assert.deepEqual(rankKnowledge("202614",rows),[]);
});
test("alphanumeric identifiers are not fuzzy matched",()=>{
 const rows=[doc("a.txt","Reference ABC12345."),doc("b.txt","Reference ABC12346.")];
 assert.deepEqual(rankKnowledge("ABC12345",rows).map(r=>r.fileName),["a.txt"]);
 assert.deepEqual(rankKnowledge("ABC12347",rows),[]);
});
test("phrase bonuses require complete tokens",()=>{
 const rows=[doc("a.txt","alpha gamma"),doc("b.txt","alpha betamax"),doc("c.txt","alpha beta")];
 const ranked=rankKnowledge("alpha beta",rows);
 assert.equal(ranked[0].fileName,"c.txt");
 const a=ranked.find(x=>x.fileName==="a.txt"),b=ranked.find(x=>x.fileName==="b.txt");
 assert.equal(a.score,b.score);
});
test("ordinary alphabetic typo tolerance and account-local repeatability remain intact",()=>{
 const rows=[doc("a.txt","Token pricing and model limits."),doc("b.txt","Flowers and birds.")];
 assert.equal(rankKnowledge("tokens",rows)[0]?.fileName,"a.txt");
 assert.deepEqual(rankKnowledge("tokens",rows),rankKnowledge("tokens",rows));
 assert.deepEqual(rankKnowledge("tokens",[rows[1]]),[]);
});

test("explicit hyphenated and underscore identifiers require a complete literal match",()=>{
 const rows=[doc("wrong.txt","ZR-728 projesinin bütçesi 5 milyon."),doc("right.txt","ZR-729 projesinin bütçesi 17 milyon."),doc("prefix.txt","ZR-7291 projesi."),doc("other.txt","ABC-729 projesi.")];
 assert.deepEqual(rankKnowledge("ZR-729 projesinin bütçesi nedir?",rows).map(r=>r.fileName),["right.txt"]);
 assert.deepEqual(rankKnowledge("ZR-730 projesinin bütçesi nedir?",rows),[]);
 assert.deepEqual(rankKnowledge("ZR-728 ve ZR-729 projelerini karşılaştır",rows).map(r=>r.fileName).sort(),["right.txt","wrong.txt"]);
 assert.equal(rankKnowledge("NX_42",[doc("x","NX_42 kayıt"),doc("y","NX_421 kayıt")])[0]?.fileName,"x");
 assert.equal(rankKnowledge("OR-72",[doc("short","OR-72")]).length,1);
});

test("query weights preserve exact BM25 scores and filename bonus across documents",()=>{
 const rows=[doc("alpha.txt","alpha alpha gamma"),doc("other.txt","alpha beta"),doc("third.txt","beta delta")];
 const result=rankKnowledge("alpha",rows);
 const idf=Math.log(1+(3-2+0.5)/(2+0.5));
 const expected=(frequency,length,bonus)=>idf*(frequency*2.2)/(frequency+1.2*(0.25+0.75*length/220))+bonus;
 assert.deepEqual(result.map(r=>r.fileName),["alpha.txt","other.txt"]);
 assert.equal(result[0].score,expected(2,3,0.2));
 assert.equal(result[1].score,expected(1,2,0));
});
test("equal scores retain original document order and late passages remain eligible",()=>{
 const content="unrelated ".repeat(400)+"alpha beta";
 const rows=[doc("first.txt",content),doc("second.txt",content)];
 const result=rankKnowledge("alpha beta",rows);
 assert.deepEqual(result.map(r=>r.fileName),["first.txt","second.txt"]);
 assert.equal(result[0].score,result[1].score);
 assert.match(result[0].content,/alpha beta/);
});
