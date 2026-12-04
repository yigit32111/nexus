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
