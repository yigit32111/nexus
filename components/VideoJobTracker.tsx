"use client";
import {useEffect,useRef,useState} from "react";
import {Clock,RefreshCw} from "lucide-react";
import {videoAssetId} from "../lib/providers/video-assets";
import {parseVideoJobStatusView,VIDEO_JOB_LABELS,type JobStatusView} from "../lib/providers/video-job-status-view";
export function VideoJobTracker({accountId}:{accountId:string}){
 const [input,setInput]=useState(""),[job,setJob]=useState<JobStatusView|null>(null),[loading,setLoading]=useState(false),[notice,setNotice]=useState("");
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>pending.current?.abort(),[]);
 const id=videoAssetId(input.trim());
 function change(value:string){
  pending.current?.abort();pending.current=null;
  setInput(value);setJob(null);setNotice("");setLoading(false);
 }
 async function lookup(){
  if(!id||pending.current)return;
  const c=new AbortController();pending.current=c;
  setLoading(true);setJob(null);setNotice("");
  try{
   const response=await fetch("/api/video/jobs/"+encodeURIComponent(id),{cache:"no-store",credentials:"same-origin",headers:{"X-Nexus-Video-Account":accountId},signal:AbortSignal.any([c.signal,AbortSignal.timeout(6000)])});
   if(c.signal.aborted||pending.current!==c)return;
   if(!response.ok){setNotice(response.status===404?"Bu hesapta video işi bulunamadı veya takip etkin değil.":"Video durumu alınamadı.");return;}
   const parsed=parseVideoJobStatusView(await response.json(),id);
   if(c.signal.aborted||pending.current!==c)return;
   if(!parsed){setNotice("Video durumu doğrulanamadı.");return;}
   setJob(parsed);
  }catch{if(!c.signal.aborted&&pending.current===c)setNotice("Video durumu alınamadı.");}
  finally{if(pending.current===c){pending.current=null;if(!c.signal.aborted)setLoading(false);}}
 }
 return <section className="vs-panel vs-job-tracker">
  <div className="vs-panel-title"><Clock size={18}/><h3>Video işlem takibi</h3></div>
  <p>Mevcut bir video işinin durumunu kontrol et. Bu işlem video üretmez ve kredi kullanmaz.</p>
  <form onSubmit={e=>{e.preventDefault();void lookup();}}>
   <label className="vs-label" htmlFor="vs-job-id">İş kimliği</label>
   <div className="vs-job-search"><input id="vs-job-id" value={input} onChange={e=>change(e.target.value)} maxLength={36} placeholder="Video iş kimliği" autoComplete="off" spellCheck={false}/><button type="submit" disabled={!id||loading}><RefreshCw size={15}/>{loading?"Kontrol ediliyor":"Durumu getir"}</button></div>
  </form>
  {notice&&<p className="vs-notice" role="status">{notice}</p>}
  {job&&<div className="vs-job-result" role="status"><strong>{VIDEO_JOB_LABELS[job.state]}</strong><small>Son güncelleme: {new Date(job.updatedAt).toLocaleString("tr-TR")}</small>{job.state==="awaiting_review"&&<p>Sağlayıcının işlemi bitirmesi, videonun güvenli olarak teslim edilebileceği anlamına gelmez.</p>}</div>}
 </section>;
}
