import {allowCloudRecall,recallCloudMemory} from "../lib/workspace/cloud-memory-recall.ts";
const approved=(text,i,category="Profil")=>({text,id:"benchmark-"+i,category,approved:true,createdAt:Date.now()-1000+i});
const name=approved("Adım Selin",1);
const base=[name,approved("Yaşım 31",2),approved("Projem Atlas",3,"Proje"),approved("Hedefim maraton koşmak",4,"Hedef")];
const cases=[
 ["Adım ne?",base,["Selin"]],
 ["Yaşım kaç?",base,["31"]],
 ["Projemin adı ne?",base,["Atlas"]],
 ["Hedefim ne?",base,["maraton"]],
 ["Satürn'ün uyduları",base,[]],
 ["Adım ne?",[{...name,approved:false}],[]],
 ["Adım ne?",[name,approved("Adım Taylan",6)],[]],
 ["Adım ne?",[name,approved("Adım Selin",7)],["Selin"]],
 ["Adım ne?",[],[]],
 ["Adım ne?",base,[],true]
];
const results=cases.map(([query,records,expected,off=false],i)=>{
 const scope={selected:true,off,greeting:false,project:false,gem:false,attachments:false,research:false,live:false,comparison:false};
 const text=allowCloudRecall(scope)?recallCloudMemory({revision:i+1,records},query):"";
 const hits=["Selin","31","Atlas","maraton","Taylan"].flatMap(key=>Array(text.split(key).length-1).fill(key));
 return {i,query,off,expected,hits,match:JSON.stringify(hits)===JSON.stringify(expected)};
});
console.log(JSON.stringify(results,null,2));
