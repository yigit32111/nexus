"use client";
import {useEffect,useState} from "react";
import {BENCHMARK_MODEL,benchmarkCases,type BenchmarkModel} from "../lib/core/model-benchmark-policy";
type Status={remoteConfigured:boolean;access:{active:boolean;expiresAt:string|null;remainingCalls:number;reservedMicrousd:number;remainingMicrousd:number;remoteAllowed:boolean}};
type Result={ok:boolean;model?:string;reply?:string;routeMs?:number;firstTokenMs?:number;providerFirstTokenMs?:number;totalMs?:number;tokensPerSecond?:number;inputTokens?:number;outputTokens?:number;costMicrousd?:number;settlement?:string;httpStatus?:number};
export function ModelBenchmark(){
 const [status,setStatus]=useState<Status|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[prompt,setPrompt]=useState<string>(benchmarkCases[0].prompt),[model,setModel]=useState<BenchmarkModel>("auto"),[results,setResults]=useState<Result[]>([]);
 async function refresh(){try{const r=await fetch("/api/admin/model-benchmark",{cache:"no-store"});if(!r.ok)throw Error();setStatus(await r.json());}catch{setMessage("Benchmark veritabanı veya erişimi hazır değil.");}}
 useEffect(()=>{void refresh();},[]);
 async function action(body:object){
  if(busy)return;setBusy(true);setMessage("");
  try{
   const r=await fetch("/api/admin/model-benchmark",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
   const data=await r.json();
   if(!r.ok){setMessage("İşlem başarısız: "+(data.error||"unknown"));await refresh();return;}
   setStatus({access:data.access,remoteConfigured:data.remoteConfigured});if(data.result)setResults(old=>[data.result,...old].slice(0,48));
  }catch{setMessage("İşlem tamamlanamadı.");}finally{setBusy(false);}
 }
 const format=(v:unknown)=>typeof v==="number"?v.toLocaleString("tr-TR",{maximumFractionDigits:1}):"—";
 const usd=(v:unknown)=>typeof v==="number"?"$"+(v/1e6).toFixed(6):"—";
 return <section id="model-benchmark" className="n51-card"><h2>Benchmark Engine 1.0 · Model performansı</h2>
 <p>Haiku 5.5 ve ücretsiz Auto için canlı yönlendirme ve sağlayıcı testi. Sohbet geçmişi, dosyalar, hafıza, karar modeli ve web araması kullanılmaz. Kişisel bilgi veya anahtar gönderme.</p>
 <p>Yetki: {status?.access.active?"Açık":"Kapalı"} · Harici OAuth: {status?.remoteConfigured?"Hazır":"Kapalı"} · 15 dakika / en fazla 48 çağrı / $0,30 toplam tahmini rezervasyon.</p>
 {status?.access.active&&<p>Kalan çağrı: {status.access.remainingCalls} · Kalan rezervasyon bütçesi: {usd(status.access.remainingMicrousd)} · Uzaktan: {status.access.remoteAllowed?"Açık":"Kapalı"}</p>}
 <button type="button" disabled={busy||!status||status.access.active} onClick={()=>void action({action:"grant",remote:false})}>15 dakika yerel test izni</button>{" "}
 <button type="button" disabled={busy||!status?.remoteConfigured||status.access.active} onClick={()=>void action({action:"grant",remote:true})}>15 dakika OAuth test izni</button>{" "}
 <button type="button" disabled={busy||!status?.access.active} onClick={()=>void action({action:"revoke"})}>Yetkiyi iptal et</button>{" "}
 <button type="button" disabled={busy} onClick={()=>void refresh()}>Durumu yenile</button>
 <p>İptal, yeni çağrıları engeller; başlamış sağlayıcı çağrısı sonuçlanabilir. Belirsiz maliyet ve sağlayıcı uyuşmazlığında test izni otomatik kapanır.</p>
 <div style={{display:"grid",gap:10,marginTop:16}}>
 <label>Test örneği <select onChange={e=>{const c=benchmarkCases.find(x=>x.id===e.target.value);if(c)setPrompt(c.prompt);}} defaultValue="chat">{benchmarkCases.map(c=><option key={c.id} value={c.id}>{c.id}</option>)}</select></label>
 <label>Model <select value={model} onChange={e=>setModel(e.target.value===BENCHMARK_MODEL?BENCHMARK_MODEL:"auto")}><option value="auto">NEXUS Auto</option><option value={BENCHMARK_MODEL}>Claude Haiku 5.5</option></select></label>
 <label>Test promptu<textarea value={prompt} onChange={e=>setPrompt(e.target.value)} maxLength={2400} rows={4}/></label>
 <button type="button" disabled={busy||!status?.access.active||status.access.remainingCalls===0||!prompt.trim()} onClick={()=>void action({action:"run",model,prompt})}>{busy?"İşleniyor…":"Tek test çalıştır"}</button>
 </div>{message&&<p role="status">{message}</p>}
 {results.map((r,i)=><details key={i} open={i===0}><summary>{r.model||"Model"} · {r.ok?"Tamamlandı":"Doğrulanamadı"}</summary>
 <p>İlk görünür token: {format(r.firstTokenMs)} ms · Sağlayıcı ilk token: {format(r.providerFirstTokenMs)} ms · Toplam: {format(r.totalMs)} ms · Yönlendirme: {format(r.routeMs)} ms</p>
 <p>Giriş/çıkış: {format(r.inputTokens)}/{format(r.outputTokens)} · Tahmini çıktı hızı: {format(r.tokensPerSecond)} token/sn · Bildirilen maliyet: {usd(r.costMicrousd)} · Mutabakat: {r.settlement||"—"}</p>
 {r.httpStatus&&<p>HTTP: {r.httpStatus}</p>}{r.reply&&<pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{r.reply}</pre>}</details>)}
 </section>;
}
