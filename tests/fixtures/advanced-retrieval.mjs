// Offline test corpus. Titles and labelled passages are synthetic, never a source of live facts.
const topics={
 current:["Ankara hava durumu","ECB interest rate","BIST kapanış","Tokyo weather","Dolar kuru","UEFA results","Türkiye enflasyonu","Earthquake alerts","NASA haberleri","Linux release","İstanbul trafiği","Bitcoin price","Benzin fiyatı","Eurovision results","Altın fiyatı","Mars mission news","Meclis kararları","Influenza bulletin","Akaryakıt vergisi","Company filings"],
 technical:["Next.js streaming","PostgreSQL indexing","Redis süre aşımı","Supabase RLS","React sunucu bileşenleri","Python asyncio","WebSocket bağlantısı","Node fetch","TypeScript daraltma","Brave API","WebKit erişilebilirlik","Tavily API","HTTP önbelleği","OAuth scopes","Docker ağları"],
 product:["SSD","Cloud storage","Ekran kartı","Hosting","Telefon","Camera","Veritabanı","CDN","E-kitap","Air travel","Robot süpürge","Domain registration","İşlemci","Bike rental","Oyun konsolu"],
 multiple:["Güneş enerjisi","Coastal erosion","Şirket güvenilirliği","Climate indicators","Elektrikli araç","Public transit","Dijital eğitim","Water quality","İklim anlaşması","Battery safety","Konut istatistikleri","Space exploration","Tarımsal üretim","Energy storage","Açık kaynak lisansları"],
};
const prompt={
 current:["Güncel bilgi bul","Find current information on"],technical:["Resmî dokümantasyon ara","Find API documentation for"],
 product:["Fiyatları karşılaştır","Compare prices for"],multiple:["İki bağımsız kaynakla araştır","Research two independent sources for"],
};
const projects=["Nexus","Atlas","Nova","Mira","Kale","Duru","Mars","Luna","Bora","Orion","Mint","Neon","Rota","Ekin","Lale"];
export const cases=Object.entries(topics).flatMap(([group,terms])=>terms.map((topic,index)=>({
 group,topic,query:prompt[group][index%2]+" "+topic,
 gold:group==="multiple"?["a","b"]:["a"],
})));
for(const [group,size] of [["memory",15],["conflict",10],["combined",10]]){
 for(let i=0;i<size;i++){
  const name=projects[i],tr=i%2===0;
  const query=group==="conflict"?(tr?name+" sürümü nedir?":"Current "+name+" version?"):
   group==="combined"?(tr?name+" için hosting araştır":"Research hosting for "+name):
   (tr?name+" projemde hangi teknolojiler kullanılıyor?":"What is the technology stack for project "+name+"?");
  cases.push({group,query,name,other:projects[(i+1)%projects.length],gold:group==="conflict"?"7.3.0":"Next.js"});
 }
}
