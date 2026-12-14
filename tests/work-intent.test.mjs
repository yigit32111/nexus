import test from "node:test";
import assert from "node:assert/strict";
import {routeWorkRequest,encodeWorkHandoff,decodeWorkHandoff} from "../lib/workspace/work-intent.ts";
test("natural Turkish and English requests select appropriate tools",()=>{
 for(const [request,tool] of [["Biyoloji sınavı hazırla","study"],["Create flashcards for cells","study"],["Haftalık çalışma planı oluştur","planner"],["PDF okuyucu aç","pdf-reader"],["Öğrenci kontrol panelini aç","student-dashboard"],["Dalga simülasyonu yap","science-simulator"],["Create a refraction simulation","science-simulator"],["Python kodu yaz ve çalıştır","code"],["JavaScript code run","code"],["Kaynaklarla fotosentezi araştır","research"],["PowerPoint sunum oluştur","files"]])assert.equal(routeWorkRequest(request)?.tool,tool,request);
 assert.equal(routeWorkRequest("Biyoloji bilgi kartları oluştur").studyMode,"cards");
 assert.equal(routeWorkRequest("Create an optics simulation").scienceMode,"optics");
 assert.equal(routeWorkRequest("Fonksiyon f(x)=x^2-4 grafiğini çiz").expression,"x^2-4");
});
test("explicit fenced code is preserved, not executed by routing",()=>{
 const req="Bu JavaScript kodunu çalıştır:\n"+String.fromCharCode(96).repeat(3)+"js\nconsole.log(42);\n"+String.fromCharCode(96).repeat(3);
 const intent=routeWorkRequest(req);
 assert.equal(intent.tool,"code");assert.equal(intent.language,"javascript");assert.equal(intent.code,"console.log(42);");
 assert.equal(routeWorkRequest(req.replace("çalıştır","çalıştırma")),null);
});
test("ambiguous, explanatory, visual and contextual requests remain in chat",()=>{
 for(const request of ["PDF nedir?","Kod nasıl çalıştırılır?","Bunu çalıştır","Bir görsel oluştur","Biyoloji sınavı için poster oluştur","Simülasyon yap","Sınav oluşturma","Merhaba","Bu konuda ne düşünüyorsun?"])assert.equal(routeWorkRequest(request),null,request);
});
test("handoffs are bounded, expire and cannot cross accounts or select arbitrary routes",()=>{
 const intent=routeWorkRequest("JavaScript kodu çalıştır");
 const raw=encodeWorkHandoff("a",intent,undefined,1000);
 assert.deepEqual(decodeWorkHandoff(raw,"a",1100),intent);
 assert.equal(decodeWorkHandoff(raw,"b",1100),null);
 assert.equal(decodeWorkHandoff(raw,"a",122000),null);
 assert.equal(decodeWorkHandoff(raw.replace('"code"','"files"'),"a",1100),null);
 assert.deepEqual(decodeWorkHandoff(encodeWorkHandoff("a","chat","Merhaba",1000),"a",1100),{tool:"chat",request:"Merhaba"});
});
