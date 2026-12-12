"use client";
import {useState} from "react";
export default function Preview({enabled,local}:{enabled:boolean;local:boolean}){
 const [mode,setMode]=useState<"chat"|"router">("router");
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 const [result,setResult]=useState("");
 async function submit(){
  if(!enabled||busy||!message.trim())return;
  setBusy(true);setResult("");
  try{
   const r=await fetch("/api/nexus-4b/preview",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({mode,message}),cache:"no-store"});
   const data=await r.json();
   setResult(r.ok?JSON.stringify(data,null,2):"Önizleme kullanılamıyor: "+String(data.error||"unknown"));
  }catch{setResult("Bağlantı tamamlanamadı. Otomatik tekrar yapılmadı.");}
  finally{setBusy(false);}
 }
 return <main className="mx-auto max-w-2xl space-y-5 p-6">
 <h1 className="text-2xl font-semibold">NEXUS-4B RC 5 · Deneysel önizleme</h1>
 <p>Yalnızca site sahibi. Bu ekran normal sohbetten bağımsızdır. {local?"Mesaj bu bilgisayardaki GPU’ya gönderilir.":"Mesaj dış GPU sağlayıcısına gönderilir."} Kişisel veya gizli bilgi girme. Router yalnızca araç önerir, araç çalıştırmaz.</p>
 <p>{enabled?(local?"Yerel GPU yapılandırılmış. ":"GPU sağlayıcısı yapılandırılmış. ")+"Günde en fazla 5 gönderim; üç dakikalık aralık.":"Önizleme kapalı. Uygun GPU ve erişim yapılandırması gerekiyor."}</p>
 <label className="block">Mod <select value={mode} onChange={e=>setMode(e.target.value==="chat"?"chat":"router")} disabled={!enabled||busy} className="block rounded border p-2"><option value="router">Beta 2 · Router</option><option value="chat">Beta 1 · Sohbet</option></select></label>
 <label className="block">Test mesajı <textarea value={message} maxLength={1000} onChange={e=>setMessage(e.target.value)} disabled={!enabled||busy} className="block w-full rounded border p-3" rows={4}/></label>
 <button type="button" disabled={!enabled||busy||!message.trim()} onClick={submit} className="rounded bg-yellow-400 px-4 py-2 text-black disabled:opacity-50">{busy?"İşleniyor…":"Test isteği gönder"}</button>
 {result&&<pre className="whitespace-pre-wrap break-words rounded border p-3" aria-live="polite">{result}</pre>}
 </main>;
}
