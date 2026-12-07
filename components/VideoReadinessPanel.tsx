"use client";
import {useEffect,useRef,useState} from "react";
import {parseVideoReadiness,type VideoGateRow} from "../lib/providers/video-release-readiness";
const text={verified:"Yapılandırma doğrulandı",unverified:"Doğrulanamadı",blocked:"Yayın engeli"};
export function VideoReadinessPanel(){
 const [rows,setRows]=useState<VideoGateRow[]|null>(null),[status,setStatus]=useState<"idle"|"loading"|"ready"|"unavailable">("idle");
 const current=useRef<AbortController|null>(null);
 useEffect(()=>()=>{current.current?.abort();current.current=null;},[]);
 async function refresh(){
  if(current.current)return;
  const controller=new AbortController();current.current=controller;setRows(null);setStatus("loading");
  const timer=window.setTimeout(()=>controller.abort(),7000);
  try{
   const response=await fetch("/api/admin/video-readiness",{cache:"no-store",signal:controller.signal});
   if(!response.ok)throw Error("unavailable");
   const result=parseVideoReadiness(await response.json());
   if(!result||controller.signal.aborted)throw Error("unavailable");
   if(current.current===controller){setRows(result);setStatus("ready");}
  }catch{if(current.current===controller)setStatus("unavailable");}
  finally{window.clearTimeout(timer);if(current.current===controller)current.current=null;}
 }
 return <section className="n51-section" id="video-readiness">
  <div className="n51-card">
   <h2>Video Engine · Yayın hazırlığı</h2>
   <strong>AI video üretimi kapalı</strong>
   <p>Bu salt okunur kontrol, bağlantı ve yapılandırma durumunu gösterir. Başarılı yapılandırma, gerçek üretim veya güvenlik kabul testi anlamına gelmez.</p>
   <button type="button" disabled={status==="loading"} onClick={()=>void refresh()}>{status==="loading"?"Kontrol ediliyor…":"Yayın koşullarını kontrol et"}</button>
   {status==="unavailable"&&<p role="status">Güncel yayın koşulları alınamadı. Üretim kapalı kalır.</p>}
   {rows&&<><p role="status">{rows.filter(row=>row.state==="verified").length}/7 koşul için yapılandırma doğrulandı.</p><dl>{rows.map(row=><div key={row.id}><dt>{row.label}</dt><dd>{text[row.state]}</dd></div>)}</dl></>}
  </div>
 </section>;
}
