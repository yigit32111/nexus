"use client";
import {useState} from "react";
type Result={table:boolean;routine:boolean;passed:boolean;enabled:boolean};
export function MemoryReadiness(){
 const [busy,setBusy]=useState(false),[result,setResult]=useState<Result|null>(null),[notice,setNotice]=useState("");
 async function check(){
  if(busy)return;
  setBusy(true);setResult(null);setNotice("");
  try{
   const response=await fetch("/api/admin/memory-readiness",{cache:"no-store",signal:AbortSignal.timeout(15000)});
   if(!response.ok){setNotice("Hafıza bağlantısı doğrulanamadı.");return;}
   const data=await response.json();
   if(!data||["table","routine","passed","enabled"].some(k=>typeof data[k]!=="boolean")){setNotice("Test sonucu doğrulanamadı.");return;}
   setResult(data);
  }catch{setNotice("Hafıza bağlantısı doğrulanamadı.");}finally{setBusy(false);}
 }
 return <section className="n51-section"><div className="n51-card" style={{display:"grid",gap:12}}>
  <h2>Kalıcı hafıza bağlantı testi</h2>
  <p>Gerçek hafıza kayıtları okunmaz veya değiştirilmez. Boş sorgu ve geçersiz sürüm isteğinin reddedilmesi sınanır.</p>
  <button type="button" disabled={busy} onClick={()=>void check()}>{busy?"Kontrol ediliyor…":"Hafıza bağlantısını sına"}</button>
  {result&&<div role="status"><p>{result.passed?"Bağlantı testi başarılı.":"Bağlantı testi eksik."}</p><p>Tablo erişimi: {result.table?"Başarılı":"Doğrulanamadı"}</p><p>Geçersiz sürüm reddi: {result.routine?"Başarılı":"Doğrulanamadı"}</p><p>Sahip önizlemesi: {result.enabled?"Etkin":"Kapalı"}</p></div>}
  {notice&&<p role="status">{notice}</p>}
 </div></section>;
}
