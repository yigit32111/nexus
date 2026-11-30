import test from "node:test";
import assert from "node:assert/strict";
import {runWorkflow,workflowPrompt} from "../lib/workspace/agent-engine.ts";
const stages=()=>[{instruction:"Planla"},{instruction:"Yaz"},{instruction:"Denetle"}];
test("remaining mode executes approved stages in order and forwards bounded results",async()=>{
 const outputs=[],prompts=[];
 await runWorkflow({topic:"Örnek konu",steps:stages(),mode:"remaining",signal:new AbortController().signal,
 ask:async p=>{prompts.push(p);return {reply:"Çıktı "+prompts.length,model:"test/free"}},onStage:(i,a)=>outputs.push([i,a.reply])});
 assert.deepEqual(outputs,[[0,"Çıktı 1"],[1,"Çıktı 2"],[2,"Çıktı 3"]]);
 assert.match(prompts[1],/Çıktı 1/);assert.match(prompts[2],/Çıktı 2/);
});
test("single mode runs exactly one pending stage",async()=>{
 let count=0;const steps=stages();steps[0].reply="Plan";
 await runWorkflow({topic:"Konu",steps,mode:"single",signal:new AbortController().signal,ask:async p=>{assert.match(p,/Plan/);return {reply:"Draft",model:"test/free"}},onStage:i=>{assert.equal(i,1);count++}});
 assert.equal(count,1);
});
test("failure stops the sequence and preserves completed results",async()=>{
 let calls=0;const completed=[];
 await assert.rejects(runWorkflow({topic:"Konu",steps:stages(),mode:"remaining",signal:new AbortController().signal,ask:async()=>{if(++calls===2)throw Error("quota");return {reply:"Plan",model:"test/free"}},onStage:i=>completed.push(i)}),/quota/);
 assert.deepEqual(completed,[0]);assert.equal(calls,2);
});
test("abort prevents additional requests and suppresses late results",async()=>{
 const controller=new AbortController();let calls=0,completed=0;
 await runWorkflow({topic:"Konu",steps:stages(),mode:"remaining",signal:controller.signal,ask:async()=>{calls++;controller.abort();return {reply:"Late",model:"test/free"}},onStage:()=>completed++});
 assert.equal(calls,1);assert.equal(completed,0);
});
test("rejects invalid stages and limits reference context",async()=>{
 const steps=stages();steps[0].reply="a".repeat(12000);
 assert.equal(workflowPrompt("Konu",steps,1).includes("a".repeat(4001)),false);
 await assert.rejects(runWorkflow({topic:"Konu",steps:Array.from({length:5},()=>({instruction:"Plan"})),mode:"remaining",signal:new AbortController().signal,ask:async()=>{throw Error("should not call")},onStage:()=>{}}),/En fazla/);
});
