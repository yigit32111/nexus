"use client";
import {useEffect,useRef,useState} from "react";
import {VIDEO_ASPECTS,VIDEO_DURATIONS,VIDEO_STYLES,parseVideoPreview,previewMimeType,previewExtension,drawVideoFrame,type VideoAspect,type VideoDuration,type VideoStyle} from "../lib/providers/video-preview";
const styleNames={orbit:"Yörünge",waves:"Dalga",grid:"Geometrik"};
const maxBytes=24*1024*1024;
export function VideoStudio(){
 const [title,setTitle]=useState("NEXUS"),[aspect,setAspect]=useState<VideoAspect>("16:9"),[duration,setDuration]=useState<VideoDuration>(5),[style,setStyle]=useState<VideoStyle>("orbit");
 const [busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[error,setError]=useState(""),[result,setResult]=useState<{url:string;extension:string}|null>(null);
 const canvas=useRef<HTMLCanvasElement>(null),active=useRef<(()=>void)|null>(null),resultUrl=useRef("");
 useEffect(()=>()=>{active.current?.();if(resultUrl.current)URL.revokeObjectURL(resultUrl.current);},[]);
 function generate(){
  const config=parseVideoPreview({title,aspect,duration,style});
  if(active.current||!config)return;
  const el=canvas.current;
  if(!el||typeof MediaRecorder==="undefined"||typeof el.captureStream!=="function"){setError("Bu tarayıcı yerel video kaydını desteklemiyor. Güncel bir masaüstü tarayıcı deneyin.");return;}
  const mime=previewMimeType(type=>MediaRecorder.isTypeSupported(type));
  if(!mime){setError("Desteklenen video kayıt biçimi bulunamadı.");return;}
  const [w,h]=VIDEO_ASPECTS[config.aspect];el.width=w;el.height=h;
  const ctx=el.getContext("2d");
  if(!ctx){setError("Video yüzeyi oluşturulamadı.");return;}
  if(resultUrl.current)URL.revokeObjectURL(resultUrl.current);
  resultUrl.current="";setResult(null);setError("");setProgress(0);setBusy(true);
  let stream:MediaStream|undefined,recorder:MediaRecorder|undefined,frame=0,timer=0,finished=false,bytes=0;
  const chunks:Blob[]=[];
  function cleanup(){
   finished=true;cancelAnimationFrame(frame);window.clearTimeout(timer);
   if(recorder){recorder.ondataavailable=null;recorder.onstop=null;recorder.onerror=null;if(recorder.state!=="inactive"){try{recorder.stop();}catch{/* already stopped */}}}
   stream?.getTracks().forEach(track=>track.stop());active.current=null;
  }
  function fail(message:string){if(finished)return;cleanup();setBusy(false);setError(message);}
  active.current=cleanup;
  try{
   drawVideoFrame(ctx,config,0);
   stream=el.captureStream(24);
   recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:1800000});
   recorder.ondataavailable=e=>{if(finished||!e.data.size)return;bytes+=e.data.size;if(bytes>maxBytes){fail("Video boyutu sınırı aşıldı.");return;}chunks.push(e.data);};
   recorder.onerror=()=>fail("Tarayıcı video kaydı başarısız oldu.");
   recorder.onstop=()=>{
    if(finished)return;
    const actual=recorder?.mimeType||mime,extension=previewExtension(actual),blob=new Blob(chunks,{type:actual});
    if(!extension||!blob.size||blob.size>maxBytes){fail("Geçerli video oluşturulamadı.");return;}
    const url=URL.createObjectURL(blob);resultUrl.current=url;cleanup();setProgress(100);setBusy(false);setResult({url,extension});
   };
   recorder.start(250);
   const start=performance.now();
   const tick=(now:number)=>{
    if(finished)return;
    const elapsed=(now-start)/1000;
    drawVideoFrame(ctx,config,elapsed);setProgress(Math.min(99,Math.floor(elapsed/config.duration*100)));
    if(elapsed>=config.duration){if(recorder?.state==="recording")recorder.stop();return;}
    frame=requestAnimationFrame(tick);
   };
   frame=requestAnimationFrame(tick);
   timer=window.setTimeout(()=>fail("Video kaydı zaman aşımına uğradı. Sekmeyi açık tutarak yeniden deneyin."),config.duration*1000+5000);
  }catch{fail("Yerel video kaydı başlatılamadı.");}
 }
 function cancel(){active.current?.();setBusy(false);setProgress(0);setError("Önizleme iptal edildi.");}
 return <section className="n51-section"><div className="n51-card" style={{display:"grid",gap:16}}>
  <h2>Yerel animasyon</h2>
  <p>Tarayıcıda hareketli bir başlık klibi oluştur. Bu yerel animasyon demosudur; metinden sahne üreten yapay zekâ değildir. AI video sağlayıcısı henüz etkin değil. Sunucuya metin veya dosya gönderilmez, API kredisi kullanılmaz.</p>
  <label>Video başlığı<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={80} disabled={busy} style={{display:"block",width:"100%",boxSizing:"border-box"}}/></label>
  <label>En-boy oranı <select value={aspect} disabled={busy} onChange={e=>setAspect(e.target.value as VideoAspect)}>{Object.keys(VIDEO_ASPECTS).map(a=><option key={a}>{a}</option>)}</select></label>
  <label>Süre <select value={duration} disabled={busy} onChange={e=>setDuration(Number(e.target.value) as VideoDuration)}>{VIDEO_DURATIONS.map(n=><option key={n} value={n}>{n} saniye</option>)}</select></label>
  <label>Animasyon <select value={style} disabled={busy} onChange={e=>setStyle(e.target.value as VideoStyle)}>{VIDEO_STYLES.map(s=><option key={s} value={s}>{styleNames[s]}</option>)}</select></label>
  <button type="button" disabled={busy||!title.trim()} onClick={generate}>Yerel video oluştur</button>
  {busy&&<><progress aria-label="Video kayıt ilerlemesi" value={progress} max={100} style={{width:"100%"}}/><button type="button" onClick={cancel}>İptal et</button></>}
  <canvas ref={canvas} aria-hidden={!busy} aria-label="Animasyon önizlemesi" style={{display:busy?"block":"none",width:"100%",maxWidth:680,borderRadius:14,background:"#080a10"}}/>
  {error&&<p role="status">{error}</p>}
  {result&&<div style={{display:"grid",gap:12}}><video src={result.url} controls playsInline preload="metadata" style={{width:"100%",maxWidth:680,borderRadius:14}} aria-label="Oluşturulan yerel video"/><a href={result.url} download={"nexus-preview."+result.extension}>Videoyu indir ({result.extension.toUpperCase()})</a><p role="status">Yerel klip hazır. Sayfadan ayrılmadan indir.</p></div>}
 </div></section>;
}
