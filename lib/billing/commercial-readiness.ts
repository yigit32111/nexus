// Readiness is advisory only. Never authorizes checkout, charges, account changes, or production launch.
export type CheckState="pass"|"blocked"|"unknown"|"review";
export type LaunchCheck={id:string;label:string;state:CheckState;detail:string};
export type CommercialInputs={
 configured:boolean;envMode:"test"|"live"|null;dbMode:"test"|"live"|null|undefined;
 paidEnabled:boolean|null;premiumCount:number|null;budget:number|null;
 pendingCount:number|null;staleCount:number|null;subscriptions:number|null;
 corePending:number|null;giftPending:number|null;creditPending:number|null;
 correlationReadable:boolean|null;correlationEnabled:boolean;
};
export function commercialChecks(x:CommercialInputs):LaunchCheck[]{
 const checks:LaunchCheck[]=[
  {id:"configuration",label:"Ödeme yapılandırması",state:x.configured?"pass":"blocked",detail:x.configured?"Gerekli sunucu ayarları ve ayrı varyant kimlikleri mevcut; sağlayıcı tarafından doğrulanmış sayılmaz.":"Ödeme sunucusu yapılandırması eksik veya geçersiz."},
  {id:"mode",label:"Ödeme ortamı",state:x.envMode==="live"?"pass":"blocked",detail:x.envMode==="live"?"Canlı mod seçilmiş; gerçek tahsilat doğrulanmadı.":x.envMode==="test"?"Test modu; gerçek tahsilat yok.":"Ödeme modu tanımlı değil."},
  {id:"binding",label:"Veritabanı ortam eşleşmesi",state:x.dbMode===undefined?"unknown":x.dbMode===null?"review":x.dbMode===x.envMode?"pass":"blocked",detail:x.dbMode===undefined?"Veritabanı ortamı okunamadı.":x.dbMode===null?"Ortam henüz bağlanmamış. Ayrı test ve canlı veritabanı doğrulanmalı.":x.dbMode===x.envMode?"Kayıtlı ortam eşleşiyor.":"Sunucu ve veritabanı ödeme ortamı uyuşmuyor."},
  {id:"models",label:"Ücretli model kataloğu",state:x.premiumCount===null?"unknown":x.premiumCount>0?"pass":"blocked",detail:x.premiumCount===null?"Kullanılabilir katalog doğrulanamadı.":x.premiumCount+" uygun katalog modeli; gerçek yanıt testi değildir."},
  {id:"quota",label:"Ücretli kullanım ve kota",state:x.paidEnabled===null||x.budget===null?"unknown":x.paidEnabled&&x.budget>0?"pass":"blocked",detail:"Sistem anahtarı ve kullanıcı günlük bütçesi; gerçek sağlayıcı limitlerini doğrulamaz."},
  {id:"settlement",label:"Bekleyen maliyet mutabakatları",state:x.pendingCount===null||x.staleCount===null?"unknown":x.staleCount>0?"blocked":x.pendingCount>0?"review":"pass",detail:x.pendingCount===null||x.staleCount===null?"Kayıtlar okunamadı.":x.pendingCount+" bekleyen işlem; "+x.staleCount+" adet 24 saatten eski."},
  {id:"other-ledgers",label:"Diğer rezervasyon kayıtları",state:[x.corePending,x.giftPending,x.creditPending].some(n=>n===null)?"unknown":[x.corePending,x.giftPending,x.creditPending].some(n=>n!==null&&n>0)?"review":"pass",detail:"Core: "+(x.corePending??"bilinmiyor")+"; Hediye: "+(x.giftPending??"bilinmiyor")+"; Credit Engine: "+(x.creditPending??"bilinmiyor")+". Kayıtlar çakışabilir; toplam borç değildir."},
  {id:"provider-correlation",label:"Sağlayıcı işlem eşleştirmesi",state:x.correlationReadable===false||!x.correlationEnabled?"blocked":x.correlationReadable===null?"unknown":"review",detail:x.correlationReadable===false?"Özel eşleştirme tablosu bulunamadı.":!x.correlationEnabled?"İşlem kimliği kaydı etkin değil.":x.correlationReadable===null?"Eşleştirme tablosu doğrulanamadı.":"Tablo okunabiliyor; kayıt yazımı ve sağlayıcı maliyeti uçtan uca doğrulanmalı."},
  {id:"payment-e2e",label:"Uçtan uca ödeme",state:"review",detail:"Ayrı test ortamında ilk ödeme, yenileme, iptal, iade, tekrar ve sıra dışı webhook teslimatı doğrulanmalı."},
  {id:"merchant-review",label:"Satıcı ve yasal hazırlık",state:"review",detail:"Sorumlu yetişkin işletme yetkilisi, sağlayıcı onayı, sözleşmeler, tüketici bilgilendirmesi ve vergi süreçlerini doğrulamalı."},
  {id:"support-review",label:"Müşteri desteği ve veri talepleri",state:"review",detail:"Gerçek destek kanalı, sorumlu kişi ve veri taleplerine yanıt süreci kurulmalı."}
 ];
 return checks;
}
export function commercialSummary(checks:readonly LaunchCheck[]){
 const count=(state:CheckState)=>checks.filter(c=>c.state===state).length;
 return {pass:count("pass"),blocked:count("blocked"),unknown:count("unknown"),review:count("review"),total:checks.length};
}
