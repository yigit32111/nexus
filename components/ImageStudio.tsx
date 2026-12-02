"use client";
import {useEffect,useState,useRef} from "react";
import Image from "next/image";
type Size="1024x1024"|"1536x1024"|"1024x1536";
const errors:Record<number,string>={400:"Görsel isteği doğrulanamadı veya sağlayıcı tarafından reddedildi.",401:"Bu araca erişim iznin yok.",402:"Günlük görsel kotası veya bütçe yetersiz.",429:"İstek sınırına ulaşıldı.",503:"Görsel aracı şu anda kullanılamıyor."};
export function ImageStudio({enabled}:{enabled:boolean}){
 const [prompt,setPrompt]=useState(""),[size,setSize]=useState<Size>("1024x1024"),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[image,setImage]=useState("");
 const requestRef=useRef<AbortController|null>(null);
 const urlRef=useRef("");
 useEffect(()=>()=>{requestRef.current?.abort();if(urlRef.current)URL.revokeObjectURL(urlRef.current);},[]);
 async function generate(){
  if(!enabled||!consent||!prompt.trim()||requestRef.current)return;
  const controller=new AbortController();requestRef.current=controller;
  setBusy(true);setError("");setConsent(false);
  if(urlRef.current)URL.revokeObjectURL(urlRef.current);
  urlRef.current="";setImage("");
  try{
   const res=await fetch("/api/image/generate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prompt,size}),cache:"no-store",signal:controller.signal});
   if(!res.ok){setError(errors[res.status]||"Görsel oluşturulamadı.");return;}
   if(res.headers.get("content-type")!=="image/jpeg")throw Error("invalid response");
   const blob=await res.blob();
   if(!blob.size||blob.size>7*1024*1024)throw Error("invalid image");
   if(controller.signal.aborted)return;
   urlRef.current=URL.createObjectURL(blob);setImage(urlRef.current);
  }catch{if(!controller.signal.aborted)setError("Görsel oluşturulamadı.");}
  finally{requestRef.current=null;if(!controller.signal.aborted)setBusy(false);}
 }
 return <section className="n51-section"><div className="n51-card" style={{display:"grid",gap:16}}>
  <h2>Image Studio</h2>
  <p>OpenAI GPT Image ile metinden yeni görsel oluştur. Görseller bu sayfada geçici olarak tutulur; indirme seçeneğiyle kaydedebilirsin.</p>
  {!enabled?<p role="status">Görsel üretimi sunucu ayarlarında kapalı.</p>:<>
   <label>Görsel açıklaması<textarea rows={5} value={prompt} maxLength={800} disabled={busy} onChange={e=>setPrompt(e.target.value)} placeholder="Örn. Geleceğin İstanbul'unu gösteren bilim kurgu illüstrasyonu" style={{display:"block",width:"100%",boxSizing:"border-box"}}/></label>
   <label>Boyut <select value={size} onChange={e=>setSize(e.target.value as Size)} disabled={busy}><option value="1024x1024">Kare · 1024 × 1024</option><option value="1536x1024">Yatay · 1536 × 1024</option><option value="1024x1536">Dikey · 1024 × 1536</option></select></label>
   <p>Orta kalite, tek görsel. Günlük bütçe rezervi $0.25; bu sağlayıcı faturası değildir ve otomatik iade edilmez. Açıklaman OpenAI'ye iletilir.</p>
   <label><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/> İstek ve bütçe rezervini onaylıyorum.</label>
   <button type="button" disabled={busy||!consent||!prompt.trim()} onClick={()=>void generate()}>{busy?"Görsel oluşturuluyor…":"Görsel üret"}</button>
   {error&&<p role="status">{error}</p>}
   {image&&<div style={{display:"grid",gap:12}}><Image src={image} width={size==="1024x1536"?1024:size==="1536x1024"?1536:1024} height={size==="1024x1536"?1536:1024} alt="Yapay zekâ ile oluşturulan görsel" unoptimized style={{width:"100%",height:"auto",maxWidth:720,borderRadius:14}}/><a href={image} download="nexus-image.jpg">Görseli indir</a></div>}
  </>}
 </div></section>;
}
