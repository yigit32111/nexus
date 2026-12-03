"use client";
import {useState} from "react";
type Result={configured:boolean;passed:boolean;upload?:boolean;download?:boolean;anonymousDenied?:boolean;cleanup?:boolean};
export function ImageStorageReadiness(){
 const [busy,setBusy]=useState(false),[result,setResult]=useState<Result|null>(null),[error,setError]=useState("");
 async function check(){
  setBusy(true);setResult(null);setError("");
  try{
   const response=await fetch("/api/admin/image-storage-probe",{method:"POST",cache:"no-store"});
   if(!response.ok){setError(response.status===429?"Testi beş dakika sonra tekrar çalıştırabilirsin.":"Depolama testi tamamlanamadı.");return;}
   setResult(await response.json());
  }catch{setError("Depolama testi tamamlanamadı.");}finally{setBusy(false);}
 }
 return <section className="n51-section"><div className="n51-card" style={{display:"grid",gap:12}}>
  <h2>Özel görsel depolama testi</h2>
  <p>285 baytlık yapay test dosyasını yükler, okur ve kaldırır. Yapay zekâ isteği veya kullanıcı görseli kullanılmaz. Bu test kalıcı sohbet depolamasını etkinleştirmez.</p>
  <button type="button" disabled={busy} onClick={()=>void check()}>{busy?"Depolama sınanıyor…":"Depolama bağlantısını sına"}</button>
  {error&&<p role="status">{error}</p>}
  {result&&<div role="status"><p>{result.passed?"Depolama testi başarılı.":result.configured?"Depolama testi eksik veya başarısız.":"Depolama yapılandırması doğrulanamadı."}</p>
   {result.configured&&<ul>{([["Yükleme",result.upload],["Dosya bütünlüğü",result.download],["Herkese açık erişim reddi",result.anonymousDenied],["Test dosyasının kaldırılması",result.cleanup]] as const).map(([label,ok])=><li key={label}>{label}: {ok?"Başarılı":"Doğrulanamadı"}</li>)}</ul>}
  </div>}
 </div></section>;
}
