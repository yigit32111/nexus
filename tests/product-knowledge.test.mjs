import test from "node:test";
import assert from "node:assert/strict";
import {productIntent,productAnswer} from "../lib/core/product-knowledge.ts";
import {offers} from "../lib/billing/offers.ts";
test("direct Turkish NEXUS product FAQs are recognized",()=>{
 for(const q of ["Özelliklerin neler?","NEXUS'un özellikleri nelerdir?","Neler yapabilirsin?","Kendini tanıt"])assert.equal(productIntent(q),"features",q);
 for(const q of ["Neden senin Pro sürümünü alayım?","Senin Pro sürümünü neden alayım?","Pro ne sunuyor?","Free ile Pro arasındaki fark nedir?","Pro kaç TL?","Pro almalı mıyım?"])assert.equal(productIntent(q),"pro",q);
 for(const q of ["ChatGPT Pro neden alayım?","Pro sürümünü satın almak için kod yaz","Özelliklerin neler? İngilizceye çevir","Bu metni analiz et: özelliklerin neler?","Pro planını etkinleştir"])assert.equal(productIntent(q),null,q);
});
test("product answers derive plan prices and allowances from configured offers",()=>{
 const reply=productAnswer("pro");
 for(const key of ["pro","plus"]){assert.ok(reply.includes(offers[key].price.toLocaleString("tr-TR")+" TL"));assert.ok(reply.includes((offers[key].allowance/1_000_000).toLocaleString("tr-TR")+" USD"));}
 assert.match(reply,/Sınırsız kullanım veya daha doğru yanıt garantisi yoktur/);
 assert.match(reply,/Free ile devam/);
 assert.match(productAnswer("features"),/açık HTTPS sayfalarını okuma/);
 assert.match(productAnswer("features"),/her hesapta etkin olduğunu garanti edemem/);
});
