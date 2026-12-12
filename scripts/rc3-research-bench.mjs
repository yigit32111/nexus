import {prepareWebSources} from "../lib/core/integrated-web-search.ts";
import {performance} from "node:perf_hooks";
const query="Türkiye enflasyon oranı yıllık değişim ve fiyat endeksi";
const rows=Array.from({length:32},(_,id)=>({
 title:id%8===0?"Türkiye enflasyon oranı "+id:"Aylık veriler "+id,
 url:"https://news"+id+".example.org/item/"+id,
 excerpt:("Açıklanan veriler ve endeks değişimleri. ".repeat(14))+(id%8===0?" Türkiye fiyat endeksi yıllık enflasyon oranı":""),
 publishedAt:"2025-03-01",
}));
const run=()=>prepareWebSources(rows,false,false,query);
for(let i=0;i<5;i++)run();
const times=Array.from({length:31},()=>{
 const start=performance.now();
 for(let j=0;j<4;j++)run();
 return (performance.now()-start)/4;
}).sort((a,b)=>a-b);
console.log(JSON.stringify({node:process.version,unit:"ms",samples:times.length,batch:4,rows:rows.length,p50:times[15],p95:times[29],first:run().map(r=>r.title)}));
