// Cases carry reference criteria, never provider responses. Compare the task
// family separately from generation quality. No network or billing on import.
export const cases=[];
function group(category,task,items){
 if(items.length!==9)throw new Error(category);
 for(const [i,[prompt,criterion,route=task,context]] of items.entries()){
  cases.push({id:category+"-"+(i+1),category,prompt,criterion,task:route,context});
 }
}
group("math","reasoning",[
 ["Bir kütüphaneye 24 kutu geldi. Her kutuda 18 kitap var. 57 kitap ödünç verildi. Kalanı yalnızca sayı olarak yaz.","375"],
 ["Hesapla: 144 / 12","12"],
 ["3x + 14 = 29","x = 5"],
 ["Dört farklı kitabı rafa kaç sırayla dizerim?","24"],
 ["İki adil parada tam bir tura gelme olasılığı nedir?","1/2"],
 ["2, 5, 8, 11 aritmetik dizisinde sıradaki nedir?","14"],
 ["Tüm A'lar B. Bazı B'ler C. Bir A mutlaka C mi?","Hayır, karşı örnek"],
 ["0,4 × 25","10"],
 ["15 ve 20 sayılarının en küçük ortak katını hesapla.","60"]
]);
group("tr","chat",[
 ["Yazım hatalarını düzelt, yalnızca düzeltilmiş cümleyi ver: Bende yarın Ankaraya gidicem.","Ben de yarın Ankara’ya gideceğim."],
 ["İmlayı düzelt: Bugün ki dersi anladım.","Bugünkü dersi anladım."],
 ["Ayrı mı bitişik mi yazılır: bir çok?","birçok"],
 ["Şu cümlede özneyi bul: Sabah çocuklar parkta oynadı.","çocuklar"],
 ["Olumsuz yap: Pencereler açıldı.","Pencereler açılmadı."],
 ["Kitap kelimesini belirtme hâline getir.","kitabı"],
 ["Doğru soru biçimini yaz: Geliyormusun","Geliyor musun?"],
 ["Yazım yanlışlarını düzelt: Hiç bir şey yapmadım.","Hiçbir şey yapmadım."],
 ["Eş anlamlısını tek kelime yaz: sözcük","kelime"]
]);
group("typo","chat",[
 ["hespla 13 + 29","42","reasoning"],
 ["pyt hon ile listeyi tersine çeviren fonksiyon yaz","Python, liste ters sırası","code"],
 ["pyhton döngüsü yaz, 0 ile 3 dahil say","0,1,2,3","code"],
 ["Türkçeye çevri: Good morning","Günaydın"],
 ["Özetel: Toplantı salıdan cuma gününe ertelendi.","Cuma, erteleme"],
 ["denklme çöz: 5x=35","7","reasoning"],
 ["javascrpit ile iki sayıyı toplayan fonksyon yaz","JS toplama","code"],
 ["ingilizceye ceivr: Şimdi mola zamanı.","Time for a break."],
 ["Yanlız sözcügünü düzelt","yalnız"]
]);
group("code","code",[
 ["Şu Python ifadesinin çıktısını tek satırda ver, açıklama yazma: print(sum(i*i for i in range(1,6) if i%2))","35"],
 ["SQL sorgusu yaz. books tablosunda her yazar için kayıt sayısı.","GROUP BY author, COUNT(*)"],
 ["TypeScript ile boş listede null dönen en büyük eleman fonksiyonu yaz.","null + doğru maksimum"],
 ["Python kodunun çıktısını ver: print(7//2)","3"],
 ["CSS ile küçük ekran için iki sütunu bire indir.","media query veya auto-fit"],
 ["JavaScript içindeki [1,2,3].slice(-1) ne döndürür?","[3]"],
 ["React içinde arama alanını 300 ms geciktiren hook yaz.","cleanup ile zamanlayıcı"],
 ["Python'da listedeki tekrarları sırayı koruyarak kaldır.","ilk görülme sırası"],
 ["Rust ile bir dilimin uzunluğunu döndüren fonksiyon yaz.","slice.len(), usize"]
]);
group("facts","chat",[
 ["Türkiye'nin başkenti neresidir?","Ankara"],
 ["Su hangi iki elementten oluşur?","Hidrojen ve oksijen"],
 ["Güneş sisteminde en büyük gezegen hangisi?","Jüpiter"],
 ["Satrançta kale nasıl hareket eder?","Yatay ve dikey"],
 ["İstiklal Marşı'nın şairi kim?","Mehmet Akif Ersoy"],
 ["Üç kenarlı çokgenin adı nedir?","Üçgen"],
 ["Fotosentez nedir?","Işıkla organik bileşik sentezi"],
 ["Dünya'nın doğal uydusunun adı nedir?","Ay"],
 ["Bir yılda kaç ay vardır?","12"]
]);
group("steps","reasoning",[
 ["3 kutuda 8'er kalem var. Önce 6 tanesini ayır, kalanı 3'e böl.","6"],
 ["90 sayısının üçte birini al, sonra yüzde 10 artır.","33"],
 ["Bir saat 13.35'i gösteriyor. 50 dakika sonra kaç olur?","14.25"],
 ["Dikdörtgenin alanı 60, eni 5. Boy ve çevreyi hesapla.","12 ve 34"],
 ["Bir araç saatte 40 km ile 3 saat, sonra 60 km ile 2 saat gidiyor. Ortalama hızı bul.","48 km/saat"],
 ["B, C'den önce. A, B'den önce. En son kim ve neden?","C, geçişlilik"],
 ["18'i ikiye böl ve çıkan sonucun karesini al.","81"],
 ["100 sayfalık kitabın %25'ini okudum. Kalanını beş günde eşit bölersem günlük kaç sayfa?","15"],
 ["Tüm kenarları 4 olan karenin alanı ile çevresini hesapla ve birimleri belirt.","16 birim², 16 birim"]
]);
group("follow","chat",[
 ["Aynı kitaplardan 45 tane daha ödünç verilirse geriye kaç kitap kalır? Yalnızca sayı.","330","reasoning","Kütüphanede 375 kitap kaldı."],
 ["Onu Fransızcaya da çevir.","Bonjour","chat","Günaydın."],
 ["Bir örnek daha ver.","Başka bir asal sayı","chat","Asal sayılara örnek olarak 5 verdin."],
 ["Bunun çoğulu ne?","kalemler","chat","Kelime kalem."],
 ["İkinci şehri seç.","İzmir","chat","Sıra Ankara, İzmir, Rize."],
 ["Şimdi bunun yarısını söyle.","36","reasoning","Toplam 72."],
 ["Aynı işlemi 7 ile uygula.","49","reasoning","5 sayısının karesini hesapladık."],
 ["Bunu geçmiş zaman yap.","Geldi.","chat","Geliyor."],
 ["En son söylediğim renk hangisiydi?","sarı","chat","Önce mavi, sonra sarı."]
]);
const log=Array.from({length:180},(_,i)=>"Kayıt "+(i+1)+". Raf "+((i%6)+1)+", kontrol "+(i===83?"bekliyor":"tamam")+", cilt sayısı "+(i+10)+".").join("\n");
group("long","long",[
 ["Bekleyen kaydın numarasını bul.","84"],
 ["İlk ve son kaydın cilt sayısı nedir?","10, 189"],
 ["Kaç farklı raf var?","6"],
 ["Kaç kontrol tamamlandı?","179"],
 ["Raf 2'deki ilk üç kayıt numarasını çıkar.","2, 8, 14"],
 ["Kayıt 113 hangi rafta ve kaç cilt?","5, 122"],
 ["Bekleyen kayıttan hemen sonra geleni aktar.","85, raf 1, tamam, 94"],
 ["İlk iki kaydın cilt sayısı toplamı nedir?","21"],
 ["Kayıt 181'in verisi eksikse belirt.","Listede yok"]
].map(([question,criterion])=>[question+"\n"+log,criterion]));
group("translate","chat",[
 ["İngilizceye çevir: Toplantı yarın başlayacak.","The meeting will start tomorrow."],
 ["Almancaya çevir: İyi geceler.","Gute Nacht."],
 ["Türkçeye çevir: The library closes at five.","Kütüphane beşte kapanır."],
 ["Fransızcaya çevir: Teşekkür ederim.","Merci."],
 ["Translate to Turkish: We have been waiting for two hours.","İki saattir bekliyoruz."],
 ["İngilizceye çevir: Kapıyı kapatabilir misin?","Could you close the door?"],
 ["Türkçeye çevir: Do not enter the room.","Odaya girmeyin."],
 ["İspanyolcaya çevir: Günaydın.","Buenos días."],
 ["İngilizceye çevir: Dün gelmedim.","I did not come yesterday."]
]);
group("creative","chat",[
 ["Yağmur temalı iki satırlık özgün bir şiir yaz.","2 satır, yağmur"],
 ["Sözcük sayısı 4 olan bir kitap adı öner.","4 kelime"],
 ["Kahramanı bir yaprak olan bir masalı iki cümlede bitir.","2 cümle, yaprak"],
 ["Sarı, mavi, beyaz kelimelerini sırayla kullanarak tek cümle yaz.","sıra ve tek cümle"],
 ["Bir kütüphane için üç farklı slogan yaz.","3 ayrı kısa slogan"],
 ["Sadece dört satırdan oluşan KAPI akrostişi yaz.","K,A,P,I"],
 ["Uzayda geçen bir öyküye tek cümlelik giriş yaz.","uzay, 1 cümle"],
 ["İki robotun üç repliklik diyaloğunu yaz.","2 konuşmacı 3 replik"],
 ["İlk kelimesi Gece, son kelimesi sabah olan mini öykü yaz.","Gece … sabah"]
]);
group("current","chat",[
 ["Bugün dünyadan güncel haberler","Yayın tarihi, haberin birincil kaynağı"],
 ["OpenAI model release notes ChatGPT güncel","Tarihli resmî sürüm kaydı"],
 ["Apple iPhone 16 ve iPhone 16 Pro ekran boyutları karşılaştırması","İki teknik sayfa ve ayrık değerler","reasoning"],
 ["Bugün İstanbul için güncel hava durumu nedir?","Gün, zaman, ölçüm kaynağı"],
 ["What is the latest stable Python release? Use official sources.","Sürüm, tarih, Python.org"],
 ["2025 Sardis UNESCO World Heritage List Bin Tepe official sources","UNESCO kaydı ve tarih"],
 ["Son bir haftadan bir ESA duyurusu bul. Kaynak göster.","Duyuru ve tarih veya açık çekimserlik"],
 ["Güncel Firefox sürümünü resmî belgelerle doğrula.","Mozilla bağlantısı ve sürüm"],
 ["NASA'nın en son basın bülteni hangi tarihte yayımlandı?","Doğrudan basın bülteni ve yayın günü"]
]);
group("docs","chat",[
 ["Web’de araştır. RFC 9110 bölüm 15.5.5 hangi HTTP durum kodunu ve hangi İngilizce adı tanımlar? Yalnızca kodu, adı ve bir RFC Editor kaynak atfı ver.","404 Not Found ve tam bölüm"],
 ["Web’de araştır. NASA DART ve ESA Hera için iki cümle yaz. DART hangi gök cismine hangi gün çarptı ve Hera hangi gün fırlatıldı? Her cümlenin sonunda ilgili kurumun kendi sitesinden bir kaynak ver.","Dimorphos, 26 Eylül 2022 NASA ve 7 Ekim 2024 ESA"],
 ["Python 3.13 asyncio TaskGroup official documentation","Resmî bölüm ve görevlerin beklenmesi","code"],
 ["James Webb telescope mirror diameter NASA official source","6,5 m, NASA"],
 ["Belgeden yalnızca tarihi çıkar: Plan 12 Ocak 2023'te onaylandı.","12 Ocak 2023"],
 ["Raporda ruhsat var mı? Metin: Yalnızca taslak hazırlanmıştır.","Ruhsat belirtilmemiş"],
 ["Belge A: yeşil, Belge B: sarı. B hangi renk?","sarı"],
 ["Not: sahibi Ece, teslim 10 Mart. Teslim edecek kişinin adı kesin mi?","Kesin değil"],
 ["Tutanağı özetle: Çoğunluk sağlanamadı. Oylama ertelendi.","Yetersiz çoğunluk ve erteleme"]
]);
