import test from "node:test";
import assert from "node:assert/strict";
import {normalizeModelSearch,filterModelCatalog,sortModelCatalog} from "../lib/core/model-picker.ts";
const models=[
 {id:"fixture/flash:free",name:"İşlem Flash",free:true,vision:true},
 {id:"fixture/logic:free",name:"Akıllı Mantık",free:true},
 {id:"fixture/pro",name:"İşlem Pro",free:false,available:false},
 {id:"fixture/alpha",name:"Aynı Ad",free:true},
 {id:"fixture/beta",name:"Aynı Ad",free:true},
];
const ids=rows=>rows.map(m=>m.id);
test("model picker folds Turkish case and accents without losing IDs",()=>{
 assert.equal(normalizeModelSearch("İŞLEM ÇÖZÜM ı"),"islem cozum i");
 assert.deepEqual(ids(filterModelCatalog(models,[],"all","ISLEM FLASH")),["fixture/flash:free"]);
 assert.deepEqual(ids(filterModelCatalog(models,[],"all","fixture/logic:free")),["fixture/logic:free"]);
});
test("multi-term queries match independent of order and compose with filters",()=>{
 assert.deepEqual(ids(filterModelCatalog(models,[],"free","flash işlem")),["fixture/flash:free"]);
 assert.deepEqual(ids(filterModelCatalog(models,[],"pro","islem")),["fixture/pro"]);
 assert.deepEqual(ids(filterModelCatalog(models,[],"vision","islem")),["fixture/flash:free"]);
 assert.deepEqual(ids(filterModelCatalog(models,["fixture/logic:free"],"favorites","mantik")),["fixture/logic:free"]);
 assert.deepEqual(filterModelCatalog(models,[],"all","flash absent"),[]);
});
test("favorites sort first then free models, with stable ID ties and no mutation",()=>{
 const sorted=sortModelCatalog(models,["fixture/pro"]);
 assert.equal(sorted[0].id,"fixture/pro");
 assert.ok(sorted.slice(1).every(m=>m.free));
 assert.ok(ids(sorted).indexOf("fixture/alpha")<ids(sorted).indexOf("fixture/beta"));
 assert.equal(models[0].id,"fixture/flash:free");
});
