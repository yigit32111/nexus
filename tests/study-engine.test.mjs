import test from "node:test";
import assert from "node:assert/strict";
import {parseStudyCards,createStudyQuiz,studyScore,reviewQueue,MAX_STUDY_TEXT} from "../lib/workspace/study-engine.ts";
const raw="A\tOne\nB\tTwo\nC\tThree\nD\tFour";
const cards=parseStudyCards(raw);
test("TSV cards preserve content and support CRLF",()=>{
 assert.deepEqual(parseStudyCards(" Hücre \t Temel birim \r\n\n"),[{term:"Hücre",definition:"Temel birim"}]);
 assert.equal(cards.length,4);
});
test("malformed, duplicate, over-limit and NUL inputs are rejected",()=>{
 for(const value of ["", "A", "A\t1\nA\t2","A\t1\nＡ\t2","A\t1\t2","A\t\0","a".repeat(MAX_STUDY_TEXT+1),Array.from({length:61},(_,i)=>i+"\tvalue").join("\n")])assert.throws(()=>parseStudyCards(value));
});
test("quiz uses only unique learner definitions and preserves correct indices",()=>{
 const qs=createStudyQuiz(cards,()=>0.42);
 assert.equal(qs.length,cards.length);
 assert.equal(new Set(qs.map(q=>q.cardIndex)).size,cards.length);
 for(const q of qs){
  assert.equal(q.options.length,4);
  assert.equal(new Set(q.options).size,4);
  assert.ok(q.options.every(x=>cards.some(c=>c.definition===x)));
  assert.equal(q.options[q.correctIndex],cards[q.cardIndex].definition);
 }
 assert.throws(()=>createStudyQuiz(cards.slice(0,3)),/quiz-count/);
});
test("score counts only valid answers",()=>{
 const qs=createStudyQuiz(cards,()=>0.5);
 const result=studyScore(qs,{0:qs[0].correctIndex,1:(qs[1].correctIndex+1)%4,2:99,3:-1});
 assert.deepEqual(result,{correct:1,answered:2,total:4,percent:50});
 assert.deepEqual(studyScore(qs,{}),{correct:0,answered:0,total:4,percent:0});
});
test("review queue includes only unreviewed or not-known cards",()=>{
 assert.deepEqual(reviewQueue(cards,{0:"known",1:"again",3:"known"}),[1,2]);
});
