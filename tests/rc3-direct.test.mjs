import assert from "node:assert/strict";
import test from "node:test";
import {automaticIntelligence} from "../lib/core/automatic-intelligence.ts";
import {imageCreationPrompt} from "../lib/chat/tool-intent.ts";

const tasks=[
 "Yazım hatalarını düzelt, yalnızca düzeltilmiş cümleyi ver: Bende yarın Ankaraya gidicem.",
 "Şu Python ifadesinin çıktısını tek satırda ver, açıklama yazma: print(sum(i*i for i in range(1,6) if i%2))"
];
const scope={attachments:false,comparison:false,live:false};
test("self-contained corrections and print expressions need no planner",()=>{
 for(const input of tasks){
  assert.equal(automaticIntelligence(input,{},scope).plannerAllowed,false);
  assert.equal(automaticIntelligence(input,{},{...scope,contextual:true}).plannerAllowed,true);
  assert.equal(automaticIntelligence(input,{thinkingMode:"deep"},scope).plannerAllowed,true);
 }
});
test("the explicit colon command is recognized without guessing paid intent",()=>{
 for(const q of ["Görsel oluştur: sarı origami","Gorsel olustur: orman"])assert.equal(imageCreationPrompt(q),q);
 for(const q of ["Görsle oluştur: deniz","Görsel oluştur: orman mı?","Görsel oluştur: hayır vazgeçtim","Görsel oluştur: orman, ama çizme","Görsel oluştur: örneğini anlat","Görsel oluştur: sadece prompt yaz","Görsel oluştur: ücretli olmasın"])assert.equal(imageCreationPrompt(q),null,q);
});
