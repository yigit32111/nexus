import test from "node:test";
import assert from "node:assert/strict";
import {routingTask} from "../lib/core/plans.ts";
test("operations with quantities route as reasoning without promoting incidental years or list lengths",()=>{
 for(const q of ["28 elmanın 6 tanesini verdim, geriye kaç kaldı?", "150 sayısını yüzde 8 artır","Bu sayının karesini 3 ile çarp","Saat 12.40, 80 dakika sonra kaç olur?"])assert.equal(routingTask(q,0),"reasoning",q);
 for(const q of ["2025 ve 2026 haberlerini özetle","Üç farklı öneri ver","Şu 2 metni çevir: 15 kişi kaldı","Bir yılda kaç ay vardır?"])assert.equal(routingTask(q,0),"chat",q);
});
test("protocol codes and release lookups are distinguishable from implementation",()=>{
 for(const q of ["HTTP durum kodu ne anlama gelir?", "latest stable Python release"])assert.equal(routingTask(q,0),"chat");
 for(const q of ["HTTP durum kodu döndüren Python fonksiyonu yaz","CSS ile kartları hizala"])assert.equal(routingTask(q,0),"code");
});
