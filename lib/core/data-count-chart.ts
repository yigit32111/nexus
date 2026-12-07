type Bar={label:string;value:number};
export function dataCountChartIntent(query:string):boolean{
 return /^(?:sayısal veri sayısı grafiği|sayısal hücre sayısı grafiği|numeric cell count chart)[.!?]?$/iu.test(query.trim());
}
export function dataCountChartReply(format:"csv"|"xlsx",bars:readonly Bar[]):string{
 const valid=bars.filter(b=>typeof b.label==="string"&&/^(?:Sütun [1-9][0-9]?|İncelenen sayfa [1-4] \/ [A-Z]{1,3})$/.test(b.label)&&Number.isSafeInteger(b.value)&&b.value>=0&&b.value<=2*1024*1024);
 if(!valid.length)return "Grafik için uygun sütun bulunamadı.";
 const selected=valid.slice(0,20);
 const scope=format==="csv"?"İlk kayıt başlık varsayıldı. İlk 12 sütundaki açık ondalık sayılar sayıldı.":"İlk dört görünür sayfanın en fazla altı sütunundaki sayısal hücreler sayıldı; formüller hariç. Tarih seri sayıları dahil olabilir. Sayfa numaraları incelenen görünür sayfa sırasıdır.";
 const omitted=valid.length>selected.length?" Grafik ilk 20 sütunla sınırlı.":"";
 const data=JSON.stringify({title:"Sayısal veri adedi",bars:selected});
 return "**Dosyadan hesaplanan veri grafiği**\n\n"+scope+omitted+" Değerler toplam veya ortalama değil, sayısal veri adedidir.\n\n"+String.fromCharCode(96,96,96)+"nexus-chart\n"+data+"\n"+String.fromCharCode(96,96,96);
}
