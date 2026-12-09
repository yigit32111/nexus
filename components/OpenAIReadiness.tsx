"use client";
import {useState} from "react";
type Result={configured:boolean;status:string;modelCount?:number;inferenceEnabled:false;features?:{special:boolean;memory:boolean;image:boolean}};
const labels:Record<string,string>={not_configured:"OPENAI_API_KEY yapılandırılmamış.",connected:"OpenAI model kataloğuna bağlantı başarılı.",unauthorized:"Anahtar veya model listeleme yetkisi doğrulanamadı.",rate_limited:"İstek sınırına ulaşıldı.",unavailable:"OpenAI bağlantısı doğrulanamadı."};
export function OpenAIReadiness(){
 const [busy,setBusy]=useState(false),[result,setResult]=useState<Result|null>(null),[error,setError]=useState("");
 async function check(){
  setBusy(true);setError("");setResult(null);
  try{
   const response=await fetch("/api/admin/openai-readiness",{method:"POST",cache:"no-store"});
   if(!response.ok){setError(response.status===429?labels.rate_limited:"Bağlantı kontrolü kullanılamıyor.");return;}
   setResult(await response.json());
  }catch{setError("Bağlantı kontrolü kullanılamıyor.");}finally{setBusy(false);}
 }
 return <section id="openai-readiness" className="n51-section"><div className="n51-card">
  <h2>OpenAI bağlantısı</h2><p>Yalnızca model kataloğu kontrol edilir. Sohbet isteği gönderilmez ve ücretli yönlendirme etkinleştirilmez.</p>
  <button type="button" disabled={busy} onClick={()=>void check()}>{busy?"Kontrol ediliyor…":"OpenAI bağlantısını kontrol et"}</button>
  {error&&<p role="status">{error}</p>}
  {result?.features&&<p>Özel araçlar: {result.features.special?"Açık":"Kapalı"} · Hafıza: {result.features.memory?"Açık":"Kapalı"} · Görsel: {result.features.image?"Açık":"Kapalı"}</p>}
  {result&&<p role="status">{labels[result.status]||labels.unavailable}{result.status==="connected"&&typeof result.modelCount==="number"?" · "+result.modelCount+" katalog kaydı.":""} Model listesi erişimi, sohbet veya bakiye erişimini kanıtlamaz.</p>}
 </div></section>;
}
