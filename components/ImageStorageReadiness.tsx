"use client";
import {useState} from "react";
type Result={configured:boolean;passed:boolean;upload?:boolean;download?:boolean;anonymousDenied?:boolean;cleanup?:boolean};
type LifecycleResult={saved:boolean;read:boolean;inventory:boolean;removed:boolean;quotaReleased:boolean;passed:boolean};
export function ImageStorageReadiness(){
 const [lifecycle,setLifecycle]=useState<LifecycleResult|null>(null);
 const [busy,setBusy]=useState(false),[result,setResult]=useState<Result|null>(null),[error,setError]=useState("");
 async function check(){
  setBusy(true);setResult(null);setError("");
  try{
   const response=await fetch("/api/admin/image-storage-probe",{method:"POST",cache:"no-store"});
   if(!response.ok){setError(response.status===429?"Testi beş dakika sonra tekrar çalıştırabilirsin.":"Depolama testi tamamlanamadı.");return;}
   setResult(await response.json());
  }catch{setError("Depolama testi tamamlanamadı.");}finally{setBusy(false);}
 }
 async function checkLifecycle(){
  if(busy)return;
  setBusy(true);setLifecycle(null);setError("");
  try{
   const response=await fetch("/api/admin/image-lifecycle-probe",{method:"POST",cache:"no-store"});
   if(!response.ok){setError(response.status===429?"Testi beş dakika sonra tekrar çalıştırabilirsin.":"Yaşam döngüsü testi tamamlanamadı.");return;}
   setLifecycle(await response.json());
  }catch{setError("Yaşam döngüsü testi tamamlanamadı.");}finally{setBusy(false);}
 }
 return <section className="n51-section"><div className="n51-card" style={{display:"grid",gap:12}}>
  <h2>Özel görsel depolama testi</h2>
  <p>285 baytlık yapay test dosyasını yükler, okur ve kaldırır. Yapay zekâ isteği veya kullanıcı görseli kullanılmaz. Bu test kalıcı sohbet depolamasını etkinleştirmez.</p>
  <button type="button" disabled={busy} onClick={()=>void check()}>{busy?"Depolama sınanıyor…":"Depolama bağlantısını sına"}</button>
  <button type="button" disabled={busy} onClick={()=>void checkLifecycle()}>Görsel yaşam döngüsünü sına (AI kredisi kullanılmaz)</button>
  <p>Test yalnızca yeni sentetik dosya kullanır. Belirsiz yükleme veya kayıt sonucu varsa kota rezervi korunabilir.</p>
  {lifecycle&&<div role="status"><p>{lifecycle.passed?"Yaşam döngüsü testi başarılı.":"Yaşam döngüsü testi eksik; envanteri kontrol et."}</p><ul>{([["Rezervasyon ve kayıt",lifecycle.saved],["Dosya bütünlüğü",lifecycle.read],["Envanter kaydı",lifecycle.inventory],["Güvenli kaldırma",lifecycle.removed],["Kota rezervinin kaldırılması",lifecycle.quotaReleased]] as const).map(([label,ok])=><li key={label}>{label}: {ok?"Başarılı":"Doğrulanamadı"}</li>)}</ul></div>}
  {error&&<p role="status">{error}</p>}
  {result&&<div role="status"><p>{result.passed?"Depolama testi başarılı.":result.configured?"Depolama testi eksik veya başarısız.":"Depolama yapılandırması doğrulanamadı."}</p>
   {result.configured&&<ul>{([["Yükleme",result.upload],["Dosya bütünlüğü",result.download],["Herkese açık erişim reddi",result.anonymousDenied],["Test dosyasının kaldırılması",result.cleanup]] as const).map(([label,ok])=><li key={label}>{label}: {ok?"Başarılı":"Doğrulanamadı"}</li>)}</ul>}
  </div>}
 </div></section>;
}
