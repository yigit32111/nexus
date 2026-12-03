"use client";
import {useEffect,useState,useRef} from "react";
import Image from "next/image";
type Size="1024x1024"|"1536x1024"|"1024x1536";
const errors:Record<number,string>={400:"Görsel isteği doğrulanamadı veya sağlayıcı tarafından reddedildi.",401:"Bu araca erişim iznin yok.",402:"Günlük görsel kotası veya bütçe yetersiz.",429:"İstek sınırına ulaşıldı.",503:"Görsel aracı şu anda kullanılamıyor."};
export function ImageStudio({enabled,provider="OpenAI",quotaDisabled=false}:{enabled:boolean;provider?:"OpenAI"|"OpenRouter";quotaDisabled?:boolean}){
 const [prompt,setPrompt]=useState(""),[size,setSize]=useState<Size>("1024x1024"),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[image,setImage]=useState("");
 const [mode,setMode]=useState<"generate"|"edit">("generate"),[source,setSource]=useState<File|null>(null);
 const requestRef=useRef<AbortController|null>(null);
 const urlRef=useRef("");
 useEffect(()=>()=>{requestRef.current?.abort();if(urlRef.current)URL.revokeObjectURL(urlRef.current);},[]);
 async function generate(){
  if(!enabled||!consent||!prompt.trim()||(mode==="edit"&&!source)||requestRef.current)return;
  const controller=new AbortController();requestRef.current=controller;
  setBusy(true);setError("");setConsent(false);
  if(urlRef.current)URL.revokeObjectURL(urlRef.current);
  urlRef.current="";setImage("");
  try{
   let inputImage:string|undefined;
   if(mode==="edit"&&source){
    inputImage=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>typeof reader.result==="string"?resolve(reader.result):reject(Error("file"));reader.onerror=()=>reject(Error("file"));reader.readAsDataURL(source);});
   }
   if(controller.signal.aborted)return;
   const res=await fetch(mode==="edit"?"/api/image/edit":"/api/image/generate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prompt,size,...(inputImage?{image:inputImage}:{})}),cache:"no-store",signal:controller.signal});
   if(!res.ok){
    const body=await res.json().catch(()=>null);
    if(res.status===429){
     setError(body?.error==="rate_limited"?"NEXUS istek sınırı: Bir dakika sonra tekrar deneyebilirsin.":body?.error==="provider_unavailable"?`${provider} API istek veya kullanım kotası dolu. Sağlayıcı limitlerini ve bakiyesini kontrol et.`:"İstek sınırına ulaşıldı. Bir dakika sonra tekrar dene.");
    }else if(body?.error==="provider_credit"){
     setError(`${provider} API bakiyesi veya sağlayıcı bütçesi yetersiz.`);
    }else if(body?.error==="busy"){
     setError("Başka bir görsel işlemi devam ediyor. İşlem tamamlandıktan sonra tekrar dene.");
    }else if(body?.error==="budget_unavailable"){
     setError("NEXUS günlük görsel kotası veya bütçesi yetersiz.");
    }else{
     setError(errors[res.status]||"Görsel oluşturulamadı.");
    }
    return;
   }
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
  <p>{provider} ile metinden yeni görsel oluştur. Görseller bu sayfada geçici olarak tutulur; indirme seçeneğiyle kaydedebilirsin.</p>
  {!enabled?<p role="status">Görsel üretimi sunucu ayarlarında kapalı.</p>:<>
   <label>İşlem <select value={mode} disabled={busy} onChange={e=>{setMode(e.target.value==="edit"?"edit":"generate");setConsent(false);setSource(null);setError("");}}><option value="generate">Yeni görsel</option><option value="edit">Görsel düzenle</option></select></label>
   {mode==="edit"&&<label>Kaynak görsel (PNG/JPEG, en fazla 2 MB)<input type="file" accept="image/png,image/jpeg" disabled={busy} onChange={e=>{const file=e.target.files?.[0];setConsent(false);if(!file||!["image/png","image/jpeg"].includes(file.type)||file.size>2*1024*1024||file.size===0){setSource(null);setError("PNG veya JPEG biçiminde, en fazla 2 MB boyutunda görsel seç.");return;}setSource(file);setError("");}}/></label>}
   <label>Görsel açıklaması<textarea rows={5} value={prompt} maxLength={800} disabled={busy} onChange={e=>setPrompt(e.target.value)} placeholder="Örn. Geleceğin İstanbul'unu gösteren bilim kurgu illüstrasyonu" style={{display:"block",width:"100%",boxSizing:"border-box"}}/></label>
   <label>Boyut <select value={size} onChange={e=>setSize(e.target.value as Size)} disabled={busy}><option value="1024x1024">Kare · 1:1</option><option value="1536x1024">Yatay · 3:2</option><option value="1024x1536">Dikey · 2:3</option></select></label>
   <p>Tek görsel. {quotaDisabled?"NEXUS günlük görsel kotası kapalı. OpenRouter kredisi kullanılır.":`İstek başına günlük bütçe rezervi ${provider==="OpenRouter"&&mode==="generate"?"$0.10":"$0.25"}; bu sağlayıcı faturası değildir ve otomatik iade edilmez.`} Açıklaman ve düzenleme için seçtiğin görsel {provider} ve ilgili model sağlayıcısına iletilir. Yalnızca paylaşma hakkına sahip olduğun görselleri kullan.</p>
   <label><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/> {quotaDisabled?"İsteği ve OpenRouter kredi kullanımını onaylıyorum.":"İstek ve bütçe rezervini onaylıyorum."}</label>
   <button type="button" disabled={busy||!consent||!prompt.trim()||(mode==="edit"&&!source)} onClick={()=>void generate()}>{busy?"Görsel oluşturuluyor…":mode==="edit"?"Görsel düzenle":"Görsel üret"}</button>
   {error&&<p role="status">{error}</p>}
   {image&&<div style={{display:"grid",gap:12}}><Image src={image} width={size==="1024x1536"?1024:size==="1536x1024"?1536:1024} height={size==="1024x1536"?1536:1024} alt="Yapay zekâ ile oluşturulan görsel" unoptimized style={{width:"100%",height:"auto",maxWidth:720,borderRadius:14}}/><a href={image} download="nexus-image.jpg">Görseli indir</a></div>}
  </>}
 </div></section>;
}
