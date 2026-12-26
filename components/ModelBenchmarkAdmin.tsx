"use client";
import type {retrievalSummary} from "../lib/chat/retrieval-metrics";
import {benchmarkSummary} from "../lib/core/benchmark-summary";
import {useState} from "react";
import {MODEL_BENCHMARK_CASES} from "../lib/core/model-benchmark";
type Result={caseId:string;model:string|null;measured:boolean;passed:boolean;elapsedMs:number;firstTokenMs:number|null;totalMs:number|null;tokenRate:number|null;promptTokens:number|null;completionTokens:number|null;costMicrousd:number|null;plannerMode:string|null};
const labels={chat:"Sohbet",math:"Matematik",logic:"Mantık",code:"Kodlama",context:"Uzun bağlam",instruction:"Talimat takibi"} as const;
const seconds=(v:number|null)=>v==null?"—":(v/1000).toFixed(2)+" sn";
export function ModelBenchmarkAdmin(){
 const [caseId,setCaseId]=useState(MODEL_BENCHMARK_CASES[0].id),[busy,setBusy]=useState(false),[error,setError]=useState(""),[results,setResults]=useState<Result[]>([]);
 const [stats,setStats]=useState<ReturnType<typeof retrievalSummary>>([]);
 async function refreshStats(){
  try{
   const response=await fetch("/api/admin/model-benchmark",{cache:"no-store"});
   const data=await response.json();
   if(!response.ok||!Array.isArray(data.retrieval))throw Error();
   setStats(data.retrieval);
  }catch{setError("Ölçümler alınamadı.");}
 }
 const summary=benchmarkSummary(results);
 async function run(){
  if(busy)return;setBusy(true);setError("");
  try{
   const r=await fetch("/api/admin/model-benchmark",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:"auto",caseId}),cache:"no-store"});
   const data=await r.json();
   if(!r.ok){setError("Test tamamlanamadı ("+r.status+"). Kota, bağlantı veya yetki durumunu kontrol et.");return;}
   setResults(prev=>[data,...prev].slice(0,24));
  }catch{setError("Test bağlantısı kesildi.");}finally{setBusy(false);}
 }
 return <section id="model-benchmark" className="n51-card">
   <details><summary>Araştırma ve hafıza ölçümleri</summary>
    <button type="button" onClick={refreshStats}>Bu sunucudaki ölçümleri getir</button>
    {stats.map(s=><p key={s.kind}>{s.kind} · n={s.latency.count} · p95 {s.latency.p95?.toFixed(1)??"—"} ms · {s.errors} hata ({s.errorRate==null?"—":(s.errorRate*100).toFixed(1)+"%"}) · {s.queries} sorgu · {s.selected} seçim · {s.candidates} aday · {s.duplicates} tekrar · {s.hits}/{s.lookups} önbellek · {s.stale} eski · {s.conflicts} çelişki
      {s.kind==="native"&&<> · Bildirilen maliyet {s.reportedMicroUsd==null?"bilinmiyor":"$"+(s.reportedMicroUsd/1e6).toFixed(6)} ({s.reported}/{s.latency.count} istek)</>}
      {s.credits!=null&&<> · {s.credits} Tavily kredisi</>}
      {s.tokens!=null&&<> · {s.tokens} embedding token</>}
      {s.attempts>0&&<> · Tahmini maliyet {s.estimatedMicroUsd==null?"bilinmiyor":"$"+(s.estimatedMicroUsd/1e6).toFixed(8)} ({s.priced}/{s.attempts} istek)</>}
    </p>)}
   </details>
   <h2>Benchmark Engine · Canlı Auto testi</h2>
   <p>24 sabit kurgu testinden birini seç. Gerçek sohbet hattı kullanılır; normal istek kotası geçerlidir. Ücretli testler henüz kapalıdır.</p>
   <label>Test kategorisi ve soru <select value={caseId} onChange={e=>setCaseId(e.target.value)} disabled={busy}>{MODEL_BENCHMARK_CASES.map(c=><option key={c.id} value={c.id}>{labels[c.category]} · {c.id}</option>)}</select></label>
   <button type="button" className="done-button" disabled={busy} onClick={run}>{busy?"Test çalışıyor…":"Auto testini çalıştır"}</button>
   {error&&<p role="alert">{error}</p>}
   <p>Ölçülen doğru yanıt: {results.filter(x=>x.measured&&x.passed).length} / {results.filter(x=>x.measured).length} · Bu oturumdaki ölçümler</p>
   {results.length>0&&<section aria-label="Oturum performansı" aria-live="polite">
     <h3>Son {results.length} testin özeti</h3>
     <p>İlk görünür yanıt ({summary.first.count} ölçüm) · p50 {seconds(summary.first.p50)} · p95 {seconds(summary.first.p95)}</p>
     <p>Sunucu süresi ({summary.total.count} ölçüm) · p50 {seconds(summary.total.p50)} · p95 {seconds(summary.total.p95)}</p>
     <p>Eksik ölçüm {summary.missing} · Bildirilen maliyet {summary.knownCost===null?"bilinmiyor":"$"+(summary.knownCost/1e6).toFixed(6)} ({summary.costCount}/{results.length} test)</p>
     {summary.groups.map(g=><div key={g.model+":"+g.category}>{g.model} · {labels[g.category]} · {g.passed}/{g.count} doğru</div>)}
     <small>Tekrarlanan sorular ayrı sayılır. Az sayıda ölçümle p95 en uzun süreyi gösterebilir.</small>
   </section>}
   {results.map((r,i)=><div className="system-info-row" key={r.caseId+"-"+i} style={{display:"grid",gap:6}}>
    <strong>{r.caseId} · {r.model??"Model doğrulanamadı"} · {r.measured?(r.passed?"Doğru":"Yanlış"):"Ölçüm eksik"}</strong>
    <span>İlk görünür yanıt: {seconds(r.firstTokenMs)} · Sunucu: {seconds(r.totalMs)} · Benchmark toplamı: {seconds(r.elapsedMs)}</span>
    <span>Yaklaşık akış hızı: {r.tokenRate??"—"} token/sn · Giriş/çıkış: {r.promptTokens??"—"} / {r.completionTokens??"—"}</span>
    <span>Model maliyeti: {r.costMicrousd==null?"Bilinmiyor":"$"+(r.costMicrousd/1e6).toFixed(6)} · Karar motoru: {r.plannerMode??"—"}</span>
   </div>)}
 </section>;
}
