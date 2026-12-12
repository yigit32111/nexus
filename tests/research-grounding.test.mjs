import test from "node:test";
import assert from "node:assert/strict";
import {collectResearchGroups} from "../lib/core/research-collection.ts";
import {reviewResearchAnswer,requestedPublishers,missingPublishers} from "../lib/core/research-grounding.ts";
import {automaticIntelligence} from "../lib/core/automatic-intelligence.ts";
import {integratedResearchRequest,prepareWebSources} from "../lib/core/integrated-web-search.ts";
import {searchPlan} from "../lib/core/tavily-search.ts";
import {followupQuery} from "../lib/core/research-intelligence.ts";
import {requestedPageLinks,readPublicPage} from "../lib/core/public-link-reader.ts";
test("sufficient evidence can complete without waiting for a hung index",{timeout:1000},async()=>{
 const c=new AbortController();
 const result=await collectResearchGroups([new Promise(()=>{}),Promise.resolve([nasa])],c.signal,c.signal,rows=>rows[0]===nasa);
 assert.deepEqual(result,[[nasa]]);
});
test("explicit web lookup avoids extra planning but comparisons keep it",()=>{
 assert.equal(plan(registry).plannerAllowed,false);
 assert.equal(plan(english).plannerAllowed,false);
 assert.equal(plan(missions).plannerAllowed,true);
 assert.equal(plan("Web'de ara. Özel bilgilerim: test@example.org").publicShort,false);
 assert.equal(plan("Bir araştırma raporunda 20 ve 40 sayılarının yüzde farkını hesapla. Ayrıca webden kaynak ara.").avoidAutomaticWeb,false);
});
const registry="Web'de ara. Türkiye'den 2025 yılında UNESCO Dünya Mirası Listesi'ne eklenen alanın resmî İngilizce adı, UNESCO dosya numarası ve kabul kriteri nedir? UNESCO'nun kendi kayıt sayfasını kaynak göster. En fazla 60 kelime.";
const missions="Web'de araştır ve NASA DART ile ESA Hera görevlerini karşılaştır. DART'ın çarptığı cismin adı ve çarpma tarihi ile Hera'nın fırlatma tarihi ve iki görevin farkını yaz. Her görev için ilgili kurumun kendi sayfasını kaynak göster. En fazla 90 kelime.";
const eclipse="Web'de araştır. Ağustos 2026'daki tam Güneş tutulması hangi gün gerçekleşti? Tam tutulma kuşağı İzlanda, İspanya ve Türkiye'den hangilerinden geçti? Parçalı görünümle karıştırma. NASA'nın ilgili sayfasına atıf yap. En fazla 60 kelime.";
const english="Search the web for the Turkish site added to UNESCO's World Heritage List in 2025. Give its exact English title, UNESCO property ID and inscription criterion. Cite the official UNESCO World Heritage Centre listing only. If you cannot verify a field, say so. Under 60 words.";
const calculation="Bir araştırma raporunda A grubunda 80 katılımcının 20'si, B grubunda 120 katılımcının 18'i başarılı. Toplam başarı oranı nedir? A'nın oranı B'ninkinden kaç yüzde puan ve göreli olarak yüzde kaç yüksek? İşlemleri göster, en fazla 60 kelime.";
const direct="Şu belgeyi açıp yalnızca 15.5.19 bölümüne dayanarak yanıtla. https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.19 — HTTP 418'in bu standarttaki başlığı nedir ve neden ayrılmıştır? Erişemiyorsan açıkça belirt. En fazla 60 kelime.";
const source={title:"Sardis and the Lydian Tumuli of Bin Tepe",url:"https://whc.unesco.org/en/list/1731/",excerpt:"Date of Inscription: 2025 Criteria: (iii) Dossier: 1731"};
const nasa={title:"DART",url:"https://science.nasa.gov/mission/dart/",excerpt:"Dimorphos 26 September 2022"};
const esa={title:"Hera",url:"https://www.esa.int/Hera",excerpt:"Hera 7 October 2024"};
const plan=q=>automaticIntelligence(q,{},{attachments:false,live:false,comparison:false});
test("retrieved destinations only, preserving literal code and matching links",()=>{
 const a=reviewResearchAnswer("Özet [web 1]. [NASA](https://nasa.gov.fake.example/x) https://fake.example/a \u0060https://code.example/\u0060",[nasa],"DART");
 assert.doesNotMatch(a,/fake\.example/);assert.match(a,/code\.example/);
 assert.match(reviewResearchAnswer(nasa.url,[nasa],"DART"),/\[web 1\]/);
 assert.doesNotMatch(reviewResearchAnswer("DART [web 12]",[nasa],"DART"),/\[web 12\]/);
});
test("official request cannot silently cite a different publication or a made-up URL",()=>{
 const a=reviewResearchAnswer("UNESCO 1668 https://whc.unesco.org/en/list/1668/",[{...source,url:"https://example.com/news",publisherHost:"whc.unesco.org"}],registry);
 assert.doesNotMatch(a,/1668/);assert.match(a,/doğrulanamadı/);
 assert.deepEqual(missingPublishers(missions,[esa]),["nasa.gov"]);
 assert.deepEqual(missingPublishers(missions,[esa,nasa]),[]);
 assert.deepEqual(requestedPublishers(eclipse),["nasa.gov"]);
});
test("official domains rank above keyword stuffing and drive provider search",()=>{
 assert.deepEqual(searchPlan({query:missions,topic:"general",fresh:false}).include_domains,["nasa.gov","esa.int"]);
 assert.equal(prepareWebSources([{title:registry,url:"https://example.org/news",excerpt:registry},source],false,false,registry)[0].url,source.url);
 assert.match(followupQuery(missions,[esa]),/site:nasa\.gov/);
 assert.equal(followupQuery(missions,[esa,nasa]),null);
});
test("unsupported record fields and mismatched cited years cannot pass as confirmed",()=>{
 for(const v of ["Dosya numarası 1668 [web 1]","Kriterler (ii), (iii) ve (iv) [web 1]","Tescil yılı 2023 [web 1]"]){
  assert.match(reviewResearchAnswer(v,[source],registry),/doğrulanamadı/);
 }
 const ok="1731 (iii) 2025 [web 1]";assert.equal(reviewResearchAnswer(ok,[source],registry),ok);
 assert.match(reviewResearchAnswer("DART 2024 [web 1]. Hera 2022 [web 2].",[nasa,esa],missions),/doğrulanamadı/);
});
test("two publishers require two actual attributions",()=>{
 assert.match(reviewResearchAnswer("NASA DART ve ESA Hera [web 2].",[nasa,esa],missions),/nasa.gov/);
 const good="DART 2022 [web 1]. Hera 2024 [web 2].";assert.equal(reviewResearchAnswer(good,[nasa,esa],missions),good);
});
test("research report is context, explicit web requests and opt-outs remain authoritative",()=>{
 for(const q of [calculation,calculation.replace("Bir araştırma raporunda ","")]){
  assert.equal(plan(q).expandResearch,false);assert.equal(plan(q).plannerAllowed,false);assert.equal(plan(q).avoidAutomaticWeb,true);
 }
 assert.equal(plan("Web'de araştır. 100 kişiden 25'i başarılı, yüzde kaç?").expandResearch,true);
 assert.equal(plan("Web kullanma. "+registry).webAllowed,false);
});
test("explicit English search removes only bounded formatting suffixes",()=>{
 assert.equal(plan(english).expandResearch,true);
 const r=integratedResearchRequest([{role:"user",content:english}],true);
 assert.ok(r.query.length<=250&&r.query.includes("UNESCO"));
 assert.equal(plan(english+" phone 01234567890").publicShort,false);
 assert.equal(plan("Search the web "+"x".repeat(260)).publicShort,false);
});
test("RFC fragment selects the exact section of the bounded public text document",async()=>{
 const [link]=requestedPageLinks(direct);
 assert.equal(requestedPageLinks("Bu belgeyi açmadan yaz https://example.com/"),null);
 const read=raw=>readPublicPage(link,new AbortController().signal,async()=>["93.184.216.34"],async u=>{
  assert.equal(u.href,"https://www.rfc-editor.org/rfc/rfc9110.txt");return {raw,html:false};
 },undefined,direct);
 const section=await read("    15.5.19.  Contents\n15.5.19.  418 (Unused)\n   reserved\n15.5.20.  Other\n  Other text");
 assert.match(section.text,/reserved/);assert.doesNotMatch(section.text,/Other|Contents/);
 assert.equal(await read("15.5.20.  Other"),null);
});
