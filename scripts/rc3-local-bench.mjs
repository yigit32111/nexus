import {performance} from "node:perf_hooks";
import {recallCloudMemory} from "../lib/workspace/cloud-memory-recall.ts";
import {rankKnowledge} from "../lib/core/knowledge-ranker.ts";
import {automaticIntelligence} from "../lib/core/automatic-intelligence.ts";
import {chooseModel} from "../lib/core/model-policy.ts";
const records=Array.from({length:100},(_,i)=>({id:String(i),text:i%4===0?"Adım Deniz":"Proje notu "+i,category:i%4===0?"Profil":"Proje",approved:true,createdAt:1700000000000+i}));
const docs=Array.from({length:32},(_,i)=>({id:String(i),fileName:"Belge "+i,content:("Konu "+i+" Saydam veri belgeleri kullanıcı arayüzü tasarımı. ").repeat(75)+(i===13?" endeksleme planı":"")}));
const models=Array.from({length:80},(_,i)=>({id:"m/"+i,context:16384,prompt:0,completion:0,request:0,image:0,supported:[],vision:false}));
const prompts=["12 + 25 kaç eder?","Merhaba","Kısaca özetler misin: Örnek cümle.","Web'de araştır: Avrupa uzay ajansı","Dosya açılmıyor, yardım eder misin?","Kodumdaki hatayı bul","Bunu öncekiyle karşılaştır","Güneş sistemi nedir?","Lütfen 62 × 4 hesapla","Şunu Türkçeye çevir: Hello there","Denklemi çöz: 3x + 2 = 8","Bir araştırma raporunda 80 kişiden 30'u başarılı. Yüzde kaç?"];
const plan=q=>automaticIntelligence(q,{},{attachments:false,comparison:false,live:false});
function measure(f,batch){
 for(let i=0;i<5;i++)f();
 const times=[];
 for(let i=0;i<31;i++){
  const start=performance.now();for(let j=0;j<batch;j++)f();
  times.push((performance.now()-start)/batch);
 }
 times.sort((a,b)=>a-b);
 return {batch,p50:times[15],p95:times[29]};
}
const memory=()=>recallCloudMemory({revision:1,records},"Adım ne?");
const rag=()=>rankKnowledge("endeksleme planı belgeleri",docs);
const auto=()=>chooseModel(models,"auto","","React fonksiyonu yaz",0,256);
console.log(JSON.stringify({node:process.version,unit:"ms",samples:31,memory:measure(memory,4),rag:measure(rag,1),auto:measure(auto,100),plannerEligible:prompts.filter(q=>plan(q).plannerAllowed).length,total:prompts.length,check:[memory(),rag()[0]?.docId,auto()?.id]}));
