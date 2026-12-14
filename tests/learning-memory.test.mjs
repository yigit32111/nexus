import test from "node:test";
import assert from "node:assert/strict";
import {learningKey,validateLearningRecord,readLearningHistory,upsertLearningRecord,summarizeLearning,LEARNING_LIMIT} from "../lib/workspace/learning-memory.ts";
const record=(overrides={})=>({id:"a",kind:"quiz",topic:"Biyoloji",at:1000,done:3,total:5,minutes:0,...overrides});
test("storage keys are distinct for distinct valid accounts",()=>{
 assert.notEqual(learningKey("00000000-0000-0000-0000-000000000001"),learningKey("00000000-0000-0000-0000-000000000002"));
 assert.throws(()=>learningKey(""));
});
test("invalid metrics and malformed records are rejected",()=>{
 for(const item of [null,{},record({done:6}),record({total:0}),record({minutes:5}),record({at:Infinity}),record({topic:"\n"}),record({kind:"unknown"}),record({id:"bad/id"})])assert.equal(validateLearningRecord(item),null);
 assert.deepEqual(validateLearningRecord(record({topic:"  Math  "})),record({topic:"Math"}));
});
test("upsert replaces a saved session rather than double counting",()=>{
 const first=upsertLearningRecord([],record());
 const next=upsertLearningRecord(first,record({done:5,at:2000}));
 assert.equal(next.length,1);
 assert.equal(next[0].done,5);
 assert.equal(first[0].done,3);
});
test("history is bounded, sorted and resilient to invalid data",()=>{
 let records=[];
 for(let i=0;i<LEARNING_LIMIT+10;i++)records=upsertLearningRecord(records,record({id:"r"+i,at:i}));
 assert.equal(records.length,LEARNING_LIMIT);
 assert.equal(records[0].id,"r"+(LEARNING_LIMIT+9));
 assert.deepEqual(readLearningHistory("bad JSON"),[]);
 assert.deepEqual(readLearningHistory(JSON.stringify([record(),record(),null])),[record()]);
});
test("dashboard aggregates actual saved metrics and uses latest quiz per topic",()=>{
 const rows=[record({id:"a",at:100,topic:"MATEMATİK",done:1,total:5}),record({id:"b",at:200,topic:"matematik",done:4,total:5}),record({id:"c",kind:"cards",done:6,total:8}),record({id:"d",kind:"plan",done:2,total:3,minutes:45}),record({id:"e",topic:"Fizik",done:2,total:5})];
 const summary=summarizeLearning(rows);
 assert.equal(summary.attempts,3);assert.equal(summary.quizCorrect,7);assert.equal(summary.quizTotal,15);
 assert.equal(summary.knownCards,6);assert.equal(summary.reviewedCards,8);
 assert.equal(summary.completedSessions,2);assert.equal(summary.minutes,45);
 assert.deepEqual(summary.topics.map(x=>[x.topic,x.percent]),[["Fizik",40],["matematik",80]]);
});
