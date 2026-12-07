"use client";
import {useRef,useEffect,useState} from "react";
import {Clapperboard,Film,Frame,RefreshCw,Sparkles,Clock,Volume2,Lock,CheckCircle2,Play,MonitorPlay} from "lucide-react";
import {VideoStudio} from "./VideoStudio";
import {VideoArchive} from "./VideoArchive";
import {VideoJobTracker} from "./VideoJobTracker";
import {catalogVideoRates} from "../lib/providers/video-price-preview";
import {buildVideoRequest,type VideoModel} from "../lib/providers/video-catalog";
const examples=["Yağmur sonrası neon ışıklı bir şehir, yavaş kamera hareketi","Gün doğumunda dağların üzerinde süzülen kamera, doğal ışık","Uzayda mavi bir gezegen, sinematik geniş açı"];
export function VideoWorkspace({accountId,statusEnabled=false}:{accountId:string;statusEnabled?:boolean}){
 const [mode,setMode]=useState<"ai"|"local"|"archive">("ai");
 const [models,setModels]=useState<VideoModel[]>([]),[modelId,setModelId]=useState(""),[prompt,setPrompt]=useState(""),[ratio,setRatio]=useState(""),[duration,setDuration]=useState(0),[resolution,setResolution]=useState(""),[audio,setAudio]=useState(false),[loading,setLoading]=useState(false),[notice,setNotice]=useState(""),[checked,setChecked]=useState(false);
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>pending.current?.abort(),[]);
 const model=models.find(m=>m.id===modelId);
 const rates=catalogVideoRates(model,duration,resolution);
 function choose(m:VideoModel){setModelId(m.id);setRatio(m.ratios.includes("16:9")?"16:9":m.ratios[0]);setDuration(m.durations[0]);setResolution(m.resolutions.includes("720p")?"720p":m.resolutions[0]);setAudio(false);setChecked(false);}
 async function refresh(){
  if(pending.current)return;
  const c=new AbortController();pending.current=c;setLoading(true);setNotice("");setChecked(false);setModels([]);setModelId("");setRatio("");setDuration(0);setResolution("");setAudio(false);
  try{
   const response=await fetch("/api/video/models",{cache:"no-store",signal:c.signal});
   if(!response.ok)throw Error("catalog");
   const body=await response.json();
   if(!Array.isArray(body.models))throw Error("catalog");
   const rows=body.models as VideoModel[];
   if(c.signal.aborted)return;
   setModels(rows);if(rows.length)choose(rows.find(m=>m.id===modelId)??rows[0]);else{setModelId("");setNotice("Uyumlu video modeli bulunamadı.");}
  }catch{if(!c.signal.aborted)setNotice("Video modelleri alınamadı. Kataloğu yeniden dene.");}
  finally{if(pending.current===c){pending.current=null;if(!c.signal.aborted)setLoading(false);}}
 }
 const valid=buildVideoRequest({model:modelId,prompt,duration,aspect_ratio:ratio,resolution,generate_audio:audio},models);
 return <div className="vs-workspace">
  <div className="vs-intro"><div><div className="vs-eyebrow"><Clapperboard size={15}/> NEXUS CREATIVE</div><h2>Fikrini harekete dönüştür.</h2><p>Video modellerini keşfet, sahneni tarif et ve üretim ayarlarını hazırla.</p></div><span className="vs-tag"><Lock size={13}/> AI üretimi kapalı</span></div>
  <div className="vs-tabs" aria-label="Video modu"><button type="button" aria-pressed={mode==="ai"} onClick={()=>setMode("ai")}><Sparkles size={17}/> Metinden video</button><button type="button" aria-pressed={mode==="local"} onClick={()=>setMode("local")}><MonitorPlay size={17}/> Yerel animasyon</button><button type="button" aria-pressed={mode==="archive"} onClick={()=>setMode("archive")}><Film size={17}/> Arşivim</button></div>
  {mode==="archive"?<VideoArchive key={accountId} accountId={accountId}/>:mode==="local"?<div className="vs-local"><VideoStudio/></div>:<div className="vs-layout">
   <div className="vs-panel vs-controls">
    <div className="vs-panel-title"><Film size={18}/><h3>Üretim ayarları</h3></div>
    <label className="vs-label" htmlFor="vs-prompt">Sahne açıklaması <span>{prompt.length}/2000</span></label>
    <textarea id="vs-prompt" rows={6} maxLength={2000} placeholder="Sahne, hareket, kamera açısı ve ışığı tarif et…" value={prompt} onChange={e=>{setPrompt(e.target.value);setChecked(false);}}/>
    <div className="vs-examples"><small>Örnek fikirler</small>{examples.map((p,i)=><button key={p} type="button" onClick={()=>{setPrompt(p);setChecked(false);}}>{["Neon şehir","Doğa","Uzay"][i]}</button>)}</div>
    <div className="vs-label"><label htmlFor="vs-model">Video modeli</label><button type="button" className="vs-quiet" disabled={loading} onClick={()=>void refresh()}><RefreshCw size={14}/>{loading?"Alınıyor…":models.length?"Yenile":"Modelleri getir"}</button></div>
    <select id="vs-model" value={modelId} disabled={loading||!models.length} onChange={e=>{const selected=models.find(m=>m.id===e.target.value);if(selected)choose(selected);}}>{!models.length&&<option value="">Model kataloğunu getir</option>}{models.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select>
    <label className="vs-label"><Frame size={16}/> En-boy oranı</label>
    <div className="vs-choices" aria-label="En-boy oranı">{(model?.ratios??["16:9","9:16","1:1"]).map(r=><button key={r} type="button" disabled={!model} aria-pressed={ratio===r} onClick={()=>{setRatio(r);setChecked(false);}}><span className={"vs-ratio "+(["9:16","9:21","3:4","2:3"].includes(r)?"vertical":r==="1:1"?"square":"wide")}/>{r}</button>)}</div>
    <div className="vs-fields"><label><span><Clock size={15}/> Süre</span><select disabled={!model} value={duration} onChange={e=>{setDuration(Number(e.target.value));setChecked(false);}}>{!model&&<option value={0}>Model seç</option>}{model?.durations.map(n=><option key={n} value={n}>{n} sn</option>)}</select></label><label><span>Çözünürlük</span><select disabled={!model} value={resolution} onChange={e=>{setResolution(e.target.value);setChecked(false);}}>{!model&&<option value="">Model seç</option>}{model?.resolutions.map(r=><option key={r}>{r}</option>)}</select></label></div>
    <label className="vs-audio"><Volume2 size={18}/><span>Ses üretimi<small>{model?.audio?"Model destekliyor":"Model seçimine bağlı"}</small></span><input type="checkbox" disabled={!model?.audio} checked={audio} onChange={e=>{setAudio(e.target.checked);setChecked(false);}}/></label>
    <div className="vs-cost"><span>Üretim maliyeti</span><strong>Teklif doğrulanmadı</strong>{rates.length>0&&<div aria-label="Katalog fiyat bilgisi">{rates.map(rate=><div key={rate.sku}><small>{rate.sku==="per-video-second"?"Temel saniye tarifesi":"Çözünürlük tarifesi"} · ${rate.perSecond}/sn</small><small>{duration} sn için tarife çarpımı: ${rate.total}</small></div>)}</div>}<small>Video için ayrı aylık kota yoktur. Etkinleştirildiğinde mevcut abonelik kredisi kullanılır; otomatik ek kredi harcanmaz. Sistem güvenlik limitleri geçerlidir.</small><small>Bu değerler yalnızca katalog tarife çarpımıdır; ses, diğer ücretler ve nihai maliyet doğrulanmadı. Üretim kapalı; kredi kullanılmaz.</small></div>
    <button type="button" className="vs-generate" disabled><Sparkles size={19}/> Video oluştur <Lock size={14}/></button>
    <button type="button" className="vs-secondary" disabled={!valid} onClick={()=>setChecked(true)}>Ayarları doğrula · ücretsiz</button>
    {notice&&<p className="vs-notice" role="status">{notice}</p>}
    {checked&&<p className="vs-notice" role="status"><CheckCircle2 size={16}/> Model ayarları geçerli. Üretim isteği gönderilmedi.</p>}
   </div>
   <div className="vs-panel vs-output"><div className="vs-panel-title"><Play size={18}/><h3>Video alanı</h3><span className="vs-tag">Önizleme</span></div>
    <div className="vs-screen"><div className="vs-film-icon"><Clapperboard size={34}/></div><h3>Videon burada görünecek</h3><p>Metinden video üretimi henüz etkin değil.</p><div className="vs-film-line"><span/><span/><span/><span/><span/></div></div>
    <div className="vs-details"><div><small>Model</small><strong>{model?.name??"Seçilmedi"}</strong></div><div><small>Format</small><strong>{ratio||"—"}</strong></div><div><small>Süre</small><strong>{duration?duration+" sn":"—"}</strong></div><div><small>Kalite</small><strong>{resolution||"—"}</strong></div></div>
    <div className="vs-output-foot"><p>Şu anda yalnızca katalog ve ayar doğrulaması kullanılabilir.</p><button type="button" className="vs-secondary" onClick={()=>setMode("local")}><Film size={16}/> Ücretsiz yerel klip oluştur</button></div>
   </div>
  </div>}
  {statusEnabled&&mode==="ai"&&<VideoJobTracker key={accountId} accountId={accountId}/>}
 </div>;
}
