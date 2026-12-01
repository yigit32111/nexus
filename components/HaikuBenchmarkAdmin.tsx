"use client";
import {useState} from "react";
import {MODEL_BENCHMARK_CASES} from "../lib/core/model-benchmark";
type Status={configured:boolean;grantCreated?:boolean;active?:boolean;pending?:boolean;blocked?:boolean;expiresAt?:string|null;calls?:number;reservedOrSpentMicrousd?:number;remainingMicrousd?:number};
type Result={caseId?:string;measured?:boolean;passed?:boolean;error?:string;settled?:boolean;firstTokenMs?:number|null;totalMs?:number|null;tokenRate?:number|null;costMicrousd?:number|null;promptTokens?:number|null;completionTokens?:number|null};
const reasons:Record<string,string>={
 invalid_metadata:"OpenRouter anahtar bilgisi doğrulanamadı.",
 limit_invalid:"Anahtarın kredi limiti 0 ile 0,30 USD arasında olmalı.",
 limit_reset:"Limit yenileme ayarı Never (yenileme yok) olmalı.",
 remaining_invalid:"Kalan sağlayıcı bütçesi doğrulanamadı.",
 byok_not_included:"OpenRouter Include BYOK in Limit ayarını aç.",
 key_type:"Ayrı bir normal inference anahtarı gerekiyor; yönetim anahtarı kabul edilmez.",
 key_expired:"Test anahtarının süresi dolmuş.",
 budget_empty:"Test anahtarının bütçesi kalmamış.",
 key_rejected:"OpenRouter test anahtarını kabul etmedi.",
 provider_unavailable:"OpenRouter anahtar doğrulama servisine ulaşılamadı.",
 disabled_or_key_not_dedicated:"Ücretli benchmark kapalı veya ayrı anahtar yapılandırılmamış.",
 owner_model_grant_missing:"Sistem sahibinin model kullanım izni bulunamadı.",
 billing_test_mode:"Faturalandırma test modunda.",
 billing_budget_unavailable:"Sistem bütçesi doğrulanamadı.",
 haiku_catalog_unavailable:"Haiku 5.5 katalogda kullanım için uygun değil.",
 benchmark_store_unavailable:"Benchmark veritabanı doğrulanamadı.",
 campaign_already_created:"Bu tek seferlik kampanya daha önce oluşturulmuş.",
 grant_unavailable:"Kampanya aktif değil, bütçe yetersiz veya mutabakat bekliyor.",
 provider_key_limit_unverified:"Sağlayıcı anahtar limiti doğrulanamadı.",
 core_budget_unavailable:"Normal istek bütçesi doğrulanamadı."
};
const dollars=(n:number|undefined|null)=>n==null?"—":"$"+(n/1e6).toFixed(6);
const seconds=(n:number|undefined|null)=>n==null?"—":(n/1000).toFixed(2)+" sn";
export function HaikuBenchmarkAdmin(){
 const [status,setStatus]=useState<Status|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[caseId,setCaseId]=useState("math-1"),[results,setResults]=useState<Result[]>([]);
 async function refresh(){
  const response=await fetch("/api/admin/haiku-benchmark",{cache:"no-store"});
  if(!response.ok)throw Error("Benchmark durumu alınamadı.");
  setStatus(await response.json());
 }
 async function action(kind:"status"|"preflight"|"open"|"revoke"|"run"){
  if(busy)return;setBusy(true);setError("");setNotice("");
  try{
   if(kind==="status"){await refresh();return;}
   const response=await fetch("/api/admin/haiku-benchmark",{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",body:JSON.stringify(kind==="run"?{action:kind,caseId}:{action:kind})});
   const data=await response.json();
   if(!response.ok||kind==="preflight"&&data.ok!==true){setError(reasons[data.error??data.reason]??("İşlem tamamlanamadı ("+response.status+")."));}
   else if(kind==="preflight")setNotice("Anahtar ve sahip yetkisi doğrulandı. Sağlayıcı kalan bütçesi: "+dollars(data.remainingMicrousd)+". Henüz model çağrısı yapılmadı.");
   else if(kind==="run")setResults(prev=>[data,...prev].slice(0,24));
   else if(kind==="revoke"&&data.ok!==true)setError("İptal doğrulanamadı.");
   await refresh();
  }catch{setError("Bağlantı veya bütçe durumu doğrulanamadı.");setStatus(null);}finally{setBusy(false);}
 }
 return <section id="haiku-benchmark" className="n51-card">
  <h2>Claude Haiku 5.5 · Ücretli benchmark</h2>
  <p>İzole sağlayıcı akışı; normal sohbet hattının toplam hızıyla aynı ölçüm değildir. Ayrı limitli anahtar ve sahip yetkisi gerekir. Tek seferlik kampanya: 15 dakika, en fazla 24 sabit test ve 0,30 USD rezervasyon sınırı.</p>
  <button type="button" disabled={busy} onClick={()=>action("status")}>Durumu kontrol et</button>
  <button type="button" disabled={busy} onClick={()=>action("preflight")}>Anahtarı ve yetkiyi doğrula (ücretsiz)</button>
  {status&&<div className="system-info-row">
   <strong>{status.configured?status.active?"Kampanya aktif":"Kampanya kapalı":"Ücretli benchmark yapılandırılmadı"}</strong>
   {status.configured&&<p>Rezervasyon/harcama: {dollars(status.reservedOrSpentMicrousd)} · Kalan: {dollars(status.remainingMicrousd)} · Test: {status.calls??0}/24</p>}
   {status.pending&&<p role="alert">Bekleyen mutabakat var. Yeni ücretli testler durduruldu.</p>}
   {status.blocked&&<p role="alert">Maliyet sınırı aşıldı; kampanya durduruldu.</p>}
   {status.configured&&!status.grantCreated&&<button type="button" disabled={busy} onClick={()=>action("open")}>15 dakika / 0,30 USD kampanyasını onayla</button>}
   {status.active&&<button type="button" disabled={busy} onClick={()=>action("revoke")}>Kampanyayı iptal et</button>}
  </div>}
  <label>Test sorusu <select value={caseId} disabled={busy} onChange={e=>setCaseId(e.target.value)}>{MODEL_BENCHMARK_CASES.map(c=><option key={c.id} value={c.id}>{c.id}</option>)}</select></label>
  <button type="button" disabled={busy||!status?.active||!!status.pending||!!status.blocked||!status.remainingMicrousd} onClick={()=>action("run")}>{busy?"İşleniyor…":"Haiku testini çalıştır"}</button>
  {error&&<p role="alert">{error}</p>}
  {notice&&<p role="status">{notice}</p>}
  {results.map((r,i)=><div key={i} className="system-info-row"><strong>{r.caseId} · {r.measured?r.passed?"Doğru":"Yanlış":"Eksik ölçüm"}</strong><p>İlk token: {seconds(r.firstTokenMs)} · Toplam: {seconds(r.totalMs)} · Yaklaşık akış: {r.tokenRate??"—"} token/sn · Maliyet: {dollars(r.costMicrousd)}</p>{r.settled===false&&<p role="alert">Maliyet mutabakatı doğrulanamadı.</p>}</div>)}
 </section>;
}
