import test from "node:test";
import assert from "node:assert/strict";
import {imageCreationPrompt} from "../lib/chat/tool-intent.ts";
test("explicit text-to-image requests dispatch with no model classifier",()=>{
 for(const q of ["Bir kuş yap","Bir kuş çiz","Kırmızı bir kuş üret","Bana gün batımı görseli oluştur","Bir logo oluştur","Draw a bird","Create an image of mountains","Bir kedi çizer misin?"])assert.equal(imageCreationPrompt(q),q,q);
 assert.equal(imageCreationPrompt("/çiz mavi kuş"),"mavi kuş");
});
test("ordinary chat, code, retrieval, explanations and negated requests never trigger paid generation",()=>{
 for(const q of ["Kuşlar nasıl uçar?","Kuş çizme","Bir oyun yap","Bir kuş çizmek için Python kodu yaz","Görsel üretme nasıl çalışır?","Bir kuş fotoğrafı bul","Bir kuş çiz ve internette araştır","Bir grafik çiz","Görseli düzenle","\"Bir kuş çiz\" ne demek?","Görsel oluşturma","Kuş hakkında bilgi ver","Bir web sitesi yap","Fenerbahçe hakkında araştırma yap"])assert.equal(imageCreationPrompt(q),null,q);
});
