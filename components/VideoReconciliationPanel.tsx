"use client";
import {useEffect,useRef,useState} from "react";
import {parseVideoReviewSummary,VIDEO_REVIEW_LABELS,type VideoReviewSummary} from "../lib/providers/video-review-summary";
export function VideoReconciliationPanel(){
 const [summary,setSummary]=useState<VideoReviewSummary|null>(null),[status,setStatus]=useState<"idle"|"loading"|"ready"|"unavailable">("idle");
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>{active.current?.abort();active.current=null;},[]);
 async function refresh(){
  if(active.current)return;
  const c=new AbortController();active.current=c;setSummary(null);setStatus("loading");
  try{
   const response=await fetch("/api/admin/video-reconciliation",{cache:"no-store",signal:AbortSignal.any([c.signal,AbortSignal.timeout(6000)])});
   if(!response.ok)throw Error("unavailable");
   const data=await response.json();
   const parsed=parseVideoReviewSummary(data?.summary);
   if(!parsed)throw Error("unavailable");
   if(active.current===c&&!c.signal.aborted){setSummary(parsed);setStatus("ready");}
  }catch{if(active.current===c&&!c.signal.aborted)setStatus("unavailable");}
  finally{if(active.current===c)active.current=null;}
 }
 return <section id="video-reconciliation" className="n51-section">
  <div className="n51-card">
   <h2>Video Engine · İşlem inceleme</h2>
   <p>Salt okunur kontrol. Sayımlar örtüşebilir; eksik arşiv normal devam eden iş olabilir. Otomatik iade, silme veya yeniden üretim yapılmaz.</p>
   <button type="button" disabled={status==="loading"} onClick={()=>void refresh()}>{status==="loading"?"Kontrol ediliyor…":"Video kayıtlarını kontrol et"}</button>
   {status==="unavailable"&&<p role="status">İnceleme verisi alınamadı veya altyapı kurulu değil. Bu durum sıfır hata anlamına gelmez.</p>}
   {summary&&<dl>{(Object.keys(VIDEO_REVIEW_LABELS) as (keyof VideoReviewSummary)[]).map(key=><div key={key}><dt>{VIDEO_REVIEW_LABELS[key]}</dt><dd>{summary[key].toLocaleString("tr-TR")}</dd></div>)}</dl>}
  </div>
 </section>;
}
