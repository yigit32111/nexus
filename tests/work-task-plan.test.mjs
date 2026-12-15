import test from "node:test";
import assert from "node:assert/strict";
import {buildTaskPlan,workflowFinal} from "../lib/workspace/task-plan.ts";
import {parsePresentation} from "../lib/workspace/presentation-plan.ts";
import {routeWorkRequest,encodeWorkHandoff,decodeWorkHandoff} from "../lib/workspace/work-intent.ts";
test("explicit multistage requests select a plan; ordinary exports keep direct routing",()=>{
 const request="Fotosentez hakkında aşama aşama PowerPoint sunum hazırla";
 const intent=routeWorkRequest(request);
 assert.equal(intent.tool,"workflow");
 assert.deepEqual(decodeWorkHandoff(encodeWorkHandoff("owner",intent,undefined,1000),"owner",1100),intent);
 assert.equal(routeWorkRequest("PowerPoint sunum oluştur").tool,"files");
 assert.notEqual(routeWorkRequest("Kaynaklarla araştır ve aşama aşama PDF rapor hazırla")?.tool,"workflow");
 assert.equal(routeWorkRequest("Adım adım PDF rapor hazırlama"),null);
});
test("plans are bounded and output-specific, with no model call",()=>{
 const plan=buildTaskPlan("Bir PowerPoint sunum oluştur");
 assert.equal(plan.output,"pptx");assert.equal(plan.steps.length,3);assert.match(plan.steps[2].instruction,/15 slayt/);
 assert.equal(buildTaskPlan("Prepare a PDF report","en").output,"pdf");
 assert.equal(buildTaskPlan("Word belgesi hazırla").output,"docx");
 assert.throws(()=>buildTaskPlan("x".repeat(2001)));
 assert.equal(workflowFinal(plan.steps),null);
 assert.equal(workflowFinal(plan.steps.map((s,i)=>({...s,reply:"answer "+i}))),"answer 2");
});
test("presentation parser preserves ordered slide titles and bullet text",()=>{
 assert.deepEqual(parsePresentation("## Giriş\n- Birinci\n- İkinci\n\n## Sonuç\n* Özet"),[{title:"Giriş",bullets:["Birinci","İkinci"]},{title:"Sonuç",bullets:["Özet"]}]);
});
test("invalid or excessive presentation content is rejected instead of truncated",()=>{
 for(const bad of ["","- no heading","## Empty","## Title\nOther text","## Title\n- "+"x".repeat(181),"## "+"x".repeat(81)+"\n- item",Array(16).fill("## Title\n- item").join("\n"),"## Title\n"+Array(6).fill("- item").join("\n")])assert.equal(parsePresentation(bad),null);
});
