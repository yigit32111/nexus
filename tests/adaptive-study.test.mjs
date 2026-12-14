import test from "node:test";
import assert from "node:assert/strict";
import {createPractice,practiceQuestion,answerPractice,practiceSummary} from "../lib/workspace/adaptive-study.ts";
const cards=Array.from({length:4},(_,i)=>({term:"Term "+i,definition:"Definition "+i}));
test("missed concepts return after two other questions with fewer choices",()=>{
 let s=createPractice(cards);
 assert.equal(practiceQuestion(cards,s,()=>0.5).options.length,4);
 s=answerPractice(s,0,false);
 assert.deepEqual(s.queue,[1,2,0,3]);
 s=answerPractice(s,1,true);s=answerPractice(s,2,true);
 const q=practiceQuestion(cards,s,()=>0.5);
 assert.equal(q.cardIndex,0);assert.equal(q.options.length,3);
 assert.equal(q.options[q.correctIndex],cards[0].definition);
 assert.equal(new Set(q.options).size,3);
});
test("two consecutive correct answers remove an item from practice",()=>{
 let s=createPractice(cards);
 for(let i=0;i<8;i++)s=answerPractice(s,s.queue[0],true);
 assert.equal(s.queue.length,0);
 assert.deepEqual(practiceSummary(s),{attempts:8,correct:8,mastered:4,unseen:0,total:4,review:[]});
 assert.equal(practiceQuestion(cards,s),null);
});
test("a missed answer resets streak and four attempts bound each item",()=>{
 let s=createPractice(cards);
 for(let i=0;i<4;i++)s=answerPractice(s,s.queue[0],true);
 s=answerPractice(s,0,false);assert.equal(s.items[0].streak,0);
 let guard=0;while(s.queue.length&&guard++<50)s=answerPractice(s,s.queue[0],false);
 assert.equal(s.queue.length,0);assert.ok(s.items.every(x=>x.attempts<=4));
 assert.equal(practiceSummary(s).mastered,0);assert.equal(practiceSummary(s).review.length,4);
});
test("large decks have a session ceiling and out-of-order answers do not change state",()=>{
 const big=Array.from({length:60},(_,i)=>({term:"T"+i,definition:"D"+i}));
 let s=createPractice(big);assert.equal(s.limit,120);
 assert.equal(answerPractice(s,1,true),s);
 for(let i=0;i<120;i++)s=answerPractice(s,s.queue[0],false);
 assert.equal(s.attempts,120);assert.equal(s.queue.length,0);
 assert.ok(s.items.every(x=>x.attempts<=4));
});
test("practice requires four distinct definitions and uses only source data",()=>{
 assert.throws(()=>createPractice(cards.slice(0,3)));
 assert.throws(()=>createPractice(cards.map(c=>({...c,definition:"same"}))));
 const s=createPractice(cards),q=practiceQuestion(cards,s,()=>0.1);
 assert.ok(q.options.every(v=>cards.some(c=>c.definition===v)));
 assert.deepEqual(practiceSummary(s).review,[0,1,2,3]);
});
