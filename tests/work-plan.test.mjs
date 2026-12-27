import test from "node:test";
import assert from "node:assert/strict";
import {planWork,parseSuggestion} from "../lib/workspace/work-plan.ts";
import {stagePrompt,runSteps,workAnswer} from "../lib/workspace/work-run.ts";
test("intent uses active context and preserves boundaries",()=>{
 const turns=[{role:"user",content:"NEXUS?"},{role:"assistant",content:"Rapor"},{role:"assistant",content:"private",memoryExcluded:true}];
 const compare=planWork("Bu soruyu iki farklı yapay zekaya sor",turns);
 assert.equal(compare.context,"NEXUS?");
 assert.equal(planWork("Bunu sunuma dönüştür",turns).context,"Rapor");
 for(const q of ["GPT ve Claude arasındaki fark nedir?","Grafik nasıl oluşturulur?","iki farklı modele sorma","PDF oluşturma","Bunu Python ile çalıştırma"])assert.equal(planWork(q),null);
 assert.equal(parseSuggestion("/admin","iki farklı görüş al"),null);
 assert.equal(parseSuggestion("compare","ikinci bir görüş al").tool,"compare");
});
test("multi-stage work composes real deliverables",()=>{
 const plan=planWork("NEXUS rakiplerini araştır, iki farklı yapay zekâya değerlendirt, fiyat karşılaştırma grafiği oluştur ve yatırımcı sunumuna dönüştür");
 assert.deepEqual(runSteps(plan),["research","first","second","summary","chart","files"]);
 assert.equal(plan.format,"pptx");
 assert.match(stagePrompt("files",plan,"evidence"),/slides/);
 assert.equal(planWork("x² − 4x + 3 fonksiyonunun grafiğini çiz ve köklerini göster").expression,"x^2 - 4x + 3");
 assert.equal(planWork("Aylık 1.000 kullanıcıyla başlayıp her ay %20 büyürsem yıl sonunda ne olur?").growth.start,1000);
 assert.equal(planWork("Yarın biyoloji sınavım var, beni çalıştır").tool,"study");
 assert.equal(planWork("Elektrik devresinde direnci artırırsam ne olur? Deneyerek görmek istiyorum.").scienceMode,"circuit");
 assert.equal(planWork("Almancamı 3 ayda A2 seviyesine çıkarmak istiyorum").tool,"planner");
});
test("comparison rejects duplicate models and incomplete replies",async t=>{
 const signal=new AbortController().signal;
 t.mock.method(globalThis,"fetch",async()=>Response.json({model:"a",reply:"one"}));
 await assert.rejects(workAnswer("user","q",signal,"a"));
 await assert.rejects(workAnswer("user","q",signal,undefined,"b"));
 globalThis.fetch.mock.mockImplementation(async()=>Response.json({model:"a",reply:"one",completionNotice:"partial"}));
 await assert.rejects(workAnswer("user","q",signal));
});
test("display removes outer prose fences, preserves actual code and inline markup",async()=>{
 const {displayWorkText}=await import("../lib/workspace/work-run.ts");
 for(const lang of ["text","markdown","md","plaintext"]){
  assert.equal(displayWorkText("```"+lang+"\n**Başlık**\nAçıklama\n```"),"**Başlık**\nAçıklama");
 }
 const code="```python\nprint('ok')\n```";
 assert.equal(displayWorkText(code),code);
 assert.equal(displayWorkText("Metin\n"+code),"Metin\n"+code);
});
