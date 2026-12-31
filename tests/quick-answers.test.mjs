import assert from "node:assert/strict";
import test from "node:test";
import {resolveFact, library} from "../lib/cache/catalog.ts";
import {questionForms} from "../lib/cache/question-forms.ts";
import {classifyRequest} from "../lib/cache/eligibility.ts";
import {defaults, parseQuickOptions, updateQuickOption} from "../lib/cache/preferences.ts";
import {buildChatRequest} from "../lib/chat/chat-request.ts";
import {DEFAULT_PREFS} from "../types/nexus.ts";

// Frozen before this change. Report recognition separately from actual cache hits.
const natural=[
["capital-tr","Türkiye'nin başkenti neresidir?","Türkiye'nin başkenti hangi şehir?","Türkiye'nin başkentinin adını yaz.","Hangi şehir Türkiye’ye başkentlik yapıyor?","Name the capital city of Türkiye.","What is the capital of Turkey?","Turkey's capital city is called what?","In which city is Turkey's capital?"],
["capital-de","Almanya'nın başkenti neresi?","Almanya’nın başkenti hangi şehir?","Almanya'nın başkentini söyler misin?","Alman başkenti hangi kenttir?","What is Germany’s capital?","Name Germany's capital.","Which is the German capital?","What is Germany's capital city called?"],
["photosynthesis","Fotosentez nedir?","Fotosentezi tanımla.","Fotosentezin anlamı ne?","Fotosentez ne demektir?","Define photosynthesis.","What is photosynthesis?","Explain photosynthesis in one sentence.","What does photosynthesis mean?"],
["apple-de","Almancada elma ne demek?","Elma kelimesinin Almancası nedir?","Elmanın Almancası ne?","Elma Almanca nasıl söylenir?","What is apple in German?","How do you say apple in German?","Translate apple into German.","What is the German for an apple?"]
];
const negatives=["Almanya'nın başkenti neresi değildi?","Türkiye’nin en büyük şehri neresidir?","Which city was the Ottoman capital?","What was the capital of Germany in 1979?","How do you say apple in Dutch?","Elma hangi mevsimde yetişir?","Explain photosynthesis in German at PhD level.","Fotosentez gece olur mu?","Alman para birimi nedir?","Ankara'nın saati kaç?","Türkiye'nin başkenti neresidir? Haritadan göster.","How do you pronounce Apfel?","What is photosynthesis in 300 words?","What is the capital of Georgia?","almanya ve türkiye başkentlerini karşılaştır","What is the capital of Turkey? Cite sources."];

function request(content) {
  const body = buildChatRequest({
    activeChat: {id:"fixture"}, prefs: {...DEFAULT_PREFS,memoryMode:"off"},
    outgoing: [{role:"user",content,createdAt:1,id:"user-turn"}],
    approvedMemory: [], area:"chat", userId:"fixture",requestModel:"auto",
    selectedFiles:[],semanticImageRouting:false,spendingChoice:"capped",
  });
  Object.assign(body.preferences,{quickAnswer:true,quickSemantic:true});
  return JSON.parse(JSON.stringify(body));
}

test("bilingual natural expressions retain the correct language and intent",()=>{
  let recognized=0;
  for (const [intent,...queries] of natural) {
    for(const [index,query] of queries.entries()){
      const match=classifyRequest(request(query));
      if(match.scope!=="PUBLIC_CACHEABLE")continue;
      assert.equal(match.fact.lang,index<4?"tr":"en",query);
      assert.equal(match.fact.intent,intent,query);
      recognized++;
    }
  }
  console.log("natural forms recognized",recognized,"of 32");
  assert.ok(recognized>=28);
  for(const q of negatives) assert.equal(resolveFact(q),undefined,q);
});

test("all generated phrases bind to one known answer and reject extra clauses",()=>{
  for(const fact of library)for(const q of questionForms(fact)){
    assert.equal(resolveFact(q),fact,q);
    for(const suffix of [" 1990"," değil"," for my family","\nsecret@example.invalid"," in detail"," in Dutch"])
      assert.equal(resolveFact(q+suffix),undefined,q+suffix);
  }
});

test("private variants of every natural expression stay out of shared lookups",()=>{
  let cases=0;
  for(const [, ...queries] of natural)for(const q of queries){
    const body=request(q);
    for(const extra of [
      {memory:"private"}, {projectId:"fixture"}, {funding:"personal_api"}, {temporary:true},
      {attachments:[{}]}, {preferences:{...body.preferences,gemId:"fixture"}},
      {preferences:{...body.preferences,systemPrompt:"private"}},
    ]){
      const result=classifyRequest({...body,...extra});
      assert.notEqual(result.scope,"PUBLIC_CACHEABLE");
      assert.equal("raw" in result,false);
      assert.equal("fact" in result,false);
      cases++;
    }
  }
  assert.equal(cases,224);
});

test("follow-ups, deliberate regenerations and unknown fields bypass public matches",()=>{
  const body=request("What is the German word for apple?");
  assert.equal(classifyRequest(body).scope,"PUBLIC_CACHEABLE");
  for(const patch of [
    {preferences:{...body.preferences,skipResponseCache:true}},
    {preferences:{...body.preferences,customProfile:"private"}},
    {model:"manual"}, {messages:[...body.messages,...body.messages]},
    {messages:[{...body.messages[0],context:"private"}]},
    {assistantContext:"private"}, {useExtra:true},
  ])assert.notEqual(classifyRequest({...body,...patch}).scope,"PUBLIC_CACHEABLE");
});

test("fresh and verified preferences cannot conflict, including migrated local state",()=>{
  const old=parseQuickOptions('{"verified":true,"fresh":true,"semantic":true}');
  assert.deepEqual(old,{...defaults,fresh:true});
  const verified=updateQuickOption(old,"verified",true);
  assert.deepEqual(verified,{...defaults,verified:true});
  const semantic=updateQuickOption(verified,"semantic",true);
  assert.equal(semantic.semantic,true);
  assert.deepEqual(updateQuickOption(semantic,"fresh",true),old);
  assert.deepEqual(updateQuickOption(semantic,"verified",false),defaults);
  assert.deepEqual(updateQuickOption(defaults,"semantic",true),defaults);
  for(const stored of [null,"{","[]",'{"verified":"true","semantic":true}'])
    assert.deepEqual(parseQuickOptions(stored),defaults);
});
