"use client";
import {useState} from "react";
import type {BenchmarkReport} from "../lib/core/live-vector-benchmark";
export function DeveloperDiagnostics(){
 const [report,setReport]=useState<BenchmarkReport|null>(null),[busy,setBusy]=useState(false),[publish,setPublish]=useState(false),[message,setMessage]=useState("");
 async function run(action:"run_fixed_benchmark"|"clear_public_report"){
  if(busy)return;
  setBusy(true);setMessage("");
  if(action==="run_fixed_benchmark")setReport(null);
  try{
   const res=await fetch("/api/admin/vector-benchmark",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(action==="run_fixed_benchmark"?{action,publish}:{action})});
   const data=await res.json();
   if(!res.ok){setMessage("İşlem başarısız: "+(typeof data.error==="string"?data.error:"unknown"));return;}
   if(action==="clear_public_report"){setMessage("Paylaşılan rapor kaldırıldı.");return;}
   setReport(data.report);setMessage(data.published?"Sabit test raporu 10 dakika boyunca MCP üzerinden herkese açık.":"Rapor yalnızca bu oturumda gösteriliyor.");
  }catch{setMessage("Tanı isteği tamamlanamadı.");}finally{setBusy(false);}
 }
 return <section id="diagnostics" className="n51-card">
  <h2>Developer Control Engine</h2>
  <p>Herkese açık MCP: <code>https://nexus-ifn5.onrender.com/api/mcp</code> · yalnızca sabit sentetik testler. Özel kullanıcı verisi veya terminal erişimi yok.</p>
  <h3>Gerçek embedding testi (site sahibi)</h3>
  <p>4 kurgusal belge ve 6 sorgu ile gerçek ücretsiz sağlayıcıyı ve yerel sıralamayı test eder. En fazla iki kota rezervasyonu ve iki embedding çağrısı yapar. Veritabanına belge veya vektör yazmaz.</p>
  <label><input type="checkbox" checked={publish} disabled={busy} onChange={e=>setPublish(e.target.checked)}/> Yalnızca kurgusal testin puanlarını 10 dakika boyunca herkese açık MCP raporunda paylaş.</label>
  <div className="nx-tool-row"><button type="button" disabled={busy} onClick={()=>void run("run_fixed_benchmark")}>{busy?"İşleniyor…":"Gerçek vektör testini çalıştır"}</button><button type="button" disabled={busy} onClick={()=>void run("clear_public_report")}>Paylaşımı kapat</button></div>
  {message&&<p role="status">{message}</p>}
  {report&&<><h3>Sonuç: {report.passed}/{report.total}</h3><p>{report.model} · {report.elapsedMs} ms · gerçek sağlayıcı, yerel sıralama (DB testi değil)</p>
  <table><thead><tr><th>Test</th><th>Beklenen</th><th>Bulunan</th><th>Benzerlik</th><th>Sonuç</th></tr></thead><tbody>{report.cases.map(c=><tr key={c.id}><td>{c.id}</td><td>{c.expected??"Yok"}</td><td>{c.actual??"Yok"}</td><td>{c.rawSimilarity===null?"—":c.rawSimilarity.toFixed(4)}</td><td>{c.pass?"Başarılı":"Başarısız"}</td></tr>)}</tbody></table></>}
 </section>;
}
