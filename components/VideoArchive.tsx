"use client";
import {useEffect,useRef,useState} from "react";
import {Film,FolderOpen,RefreshCw,Play,Download,Lock} from "lucide-react";
import {createClient} from "../utils/supabase/client";
import {parseVideoArchive,type ArchiveVideo} from "../lib/providers/video-archive";
type Preview={id:string;url:string};
export function VideoArchive({accountId}:{accountId:string}){
 const [rows,setRows]=useState<ArchiveVideo[]|null>(null),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[preview,setPreview]=useState<Preview|null>(null),[locked,setLocked]=useState(false);
 const allowed=useRef(true),listRequest=useRef<AbortController|null>(null),mediaRequest=useRef<AbortController|null>(null),objectUrl=useRef<string|null>(null);
 function releasePreview(){if(objectUrl.current){URL.revokeObjectURL(objectUrl.current);objectUrl.current=null;}}
 useEffect(()=>{
  allowed.current=true;
  const client=createClient();
  const {data:{subscription}}=client.auth.onAuthStateChange((event,session)=>{
   if(event==="SIGNED_OUT"||session?.user.id!==accountId){
    allowed.current=false;listRequest.current?.abort();mediaRequest.current?.abort();releasePreview();
    setRows(null);setPreview(null);setLocked(true);setLoading(false);setBusy(false);setNotice("Oturum değişti. Sayfayı yeniden aç.");
   }
  });
  return ()=>{allowed.current=false;subscription.unsubscribe();listRequest.current?.abort();mediaRequest.current?.abort();releasePreview();};
 },[accountId]);
 const headers={"X-Nexus-Video-Account":accountId};
 async function refresh(){
  if(!allowed.current||listRequest.current||mediaRequest.current)return;
  const c=new AbortController();listRequest.current=c;setLoading(true);setNotice("");setRows(null);releasePreview();setPreview(null);
  try{
   const response=await fetch("/api/video/assets",{headers,cache:"no-store",signal:c.signal});
   if(!allowed.current||c.signal.aborted)return;
   if(response.status===404||response.status===503){setNotice("Video arşivi henüz kullanılamıyor.");return;}
   if(!response.ok)throw Error("archive");
   const parsed=parseVideoArchive(await response.json());
   if(!parsed)throw Error("archive");
   if(allowed.current&&!c.signal.aborted)setRows(parsed);
  }catch{if(allowed.current&&!c.signal.aborted)setNotice("Arşiv alınamadı. Tekrar dene.");}
  finally{if(listRequest.current===c){listRequest.current=null;if(allowed.current&&!c.signal.aborted)setLoading(false);}}
 }
 async function play(row:ArchiveVideo){
  if(!allowed.current||listRequest.current||mediaRequest.current)return;
  const c=new AbortController();mediaRequest.current=c;setBusy(true);setNotice("");releasePreview();setPreview(null);
  try{
   const response=await fetch(row.url,{headers,cache:"no-store",signal:c.signal});
   if(!response.ok||response.status!==200||response.headers.get("content-type")?.split(";")[0]!=="video/mp4"||Number(response.headers.get("content-length"))!==row.bytes)throw Error("media");
   const blob=await response.blob();
   if(blob.size!==row.bytes)throw Error("media");
   if(!allowed.current||c.signal.aborted)return;
   const url=URL.createObjectURL(blob);objectUrl.current=url;setPreview({id:row.id,url});
  }catch{if(allowed.current&&!c.signal.aborted)setNotice("Video açılamadı. Arşivi yenile ve tekrar dene.");}
  finally{if(mediaRequest.current===c){mediaRequest.current=null;if(allowed.current&&!c.signal.aborted)setBusy(false);}}
 }
 return <section className="vs-panel vs-archive" aria-label="Kişisel video arşivi">
  <header className="vs-archive-head"><div><h3><FolderOpen size={19}/> Video arşivim</h3><p><Lock size={12}/> Yalnızca bu hesaba ait kayıtlar</p></div><button type="button" disabled={locked||loading||busy} onClick={()=>void refresh()}><RefreshCw size={15}/>{loading?"Alınıyor…":"Arşivi yenile"}</button></header>
  {notice&&<p className="vs-notice" role="status">{notice}</p>}
  <div className="vs-archive-grid">
   <div className="vs-archive-list">
    {rows?.length?rows.map((row,i)=><div className="vs-archive-row" key={row.id}><Film size={20}/><div><strong>Video {rows.length-i}</strong><small>{new Date(row.createdAt).toLocaleString("tr-TR")} · {(row.bytes/1048576).toFixed(2)} MiB</small></div><button type="button" disabled={locked||loading||busy} aria-label={"Video "+(rows.length-i)+" aç"} onClick={()=>void play(row)}><Play size={14}/> Aç</button></div>):<div className="vs-archive-empty"><FolderOpen size={30}/><strong>{rows?"Henüz kayıt yok":"Kişisel videoların"}</strong><p>{rows?"Kaydedilen videolar burada görünecek.":"Arşivi yenileyerek kayıtlarını kontrol et."}</p></div>}
   </div>
   <div className="vs-archive-preview">
    {preview?<><video key={preview.id} src={preview.url} controls playsInline preload="metadata" aria-label="Kayıtlı video"/><a href={preview.url} download={"nexus-video-"+preview.id+".mp4"}><Download size={16}/> MP4 indir</a></>:<div className="vs-archive-empty"><Play size={30}/><strong>{busy?"Video hazırlanıyor…":"Video önizlemesi"}</strong><p>Arşivden bir video seç.</p></div>}
   </div>
  </div>
 </section>;
}
