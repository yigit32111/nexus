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

test("ambiguous make requests, compound writing tasks and unrelated prefixes stay out of paid image generation",()=>{
 for(const q of ["Bir kuş yuvası yap","Bir kuş yemi yap","Bir atama yap","Bir evrak oluştur","Bir araba planı yap","Bir görsel için metin yaz","Bir logo hakkında rapor oluştur","Bir kuş çiz ve hikaye yaz","Create a bird house","Don't draw a bird","Draw a conclusion","Kuş resmi için tarif yap"])assert.equal(imageCreationPrompt(q),null,q);
 assert.equal(imageCreationPrompt("Bir mavi kuş üret"),"Bir mavi kuş üret");
});

test("real Turkish monkey request and supported animal descriptions dispatch as images",()=>{
 for(const q of ["Bana elinde muz tutan maymun üret","Elinde muz tutan bir maymun oluştur","Bana sevimli bir maymun yap","Bir goril üret","Ormanda duran bir panda oluştur","Bir fil üretir misin?","Draw a monkey","Generate a cute monkey holding a banana","Create a monkey sitting in a forest"])assert.equal(imageCreationPrompt(q),q,q);
 for(const q of ["Maymun üretme","Maymun üretmek için kod yaz","Maymun nasıl yetiştirilir?","Maymun üretimi hakkında bilgi ver","Maymun eğit","Bir maymun fotoğrafı bul","Bana bir rapor üret","Bana maymun hikayesi üret","Bana maymun hakkında metin üret","Bir maymun çiz ve internette araştır","Generate a monkey story","How to draw a monkey","Breed a monkey","Bana maymun yetiştirmek için plan üret"])assert.equal(imageCreationPrompt(q),null,q);
});
