"use client";
import {useState} from "react";
type Match={text:string;similarity:number};
export function OpenAISpecialTools({enabled}:{enabled:boolean}){
 const [mode,setMode]=useState<"knowledge"|"speech">("knowledge"),[query,setQuery]=useState(""),[documents,setDocuments]=useState(""),[speech,setSpeech]=useState(""),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[matches,setMatches]=useState<Match[]>([]),[audio,setAudio]=useState("");
 async function run(){
  if(!enabled||!consent||busy)return;
  setBusy(true);setError("");setMatches([]);setAudio("");
  const body=mode==="speech"?{kind:mode,text:speech}:{kind:mode,query,documents:documents.split("\n").map(x=>x.trim()).filter(Boolean)};
  try{
   const response=await fetch("/api/admin/openai-special",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"});
   if(!response.ok){setError(response.status===402?"Günlük bütçe veya kullanım izni yetersiz.":response.status===429?"İstek sınırına ulaşıldı.":response.status===400?"Girdi sınırlarını kontrol et.":"Özel araç şu anda kullanılamıyor.");return;}
   const result=await response.json();
   if(result.kind==="knowledge"&&Array.isArray(result.matches))setMatches(result.matches);
   else if(result.kind==="speech"&&typeof result.audio==="string")setAudio("data:audio/mpeg;base64,"+result.audio);
   else setError("Geçersiz yanıt.");
  }catch{setError("Bağlantı kurulamadı.");}finally{setBusy(false);}
 }
 return <section id="openai-special-tools" className="n51-section"><div className="n51-card">
  <h2>OpenAI özel araçlar</h2>
  <p>OpenRouter sohbet motoru değişmez. Yalnızca burada gönderilen metinler OpenAI'ye iletilir. Hassas bilgi girme.</p>
  {!enabled?<p role="status">Özel araçlar kapalı; ücretli çağrı yapılmaz.</p>:<>
   <label>Özel araç <select value={mode} disabled={busy} onChange={e=>{setMode(e.target.value==="speech"?"speech":"knowledge");setError("");setMatches([]);setAudio("");setConsent(false);}}><option value="knowledge">Anlamsal arama</option><option value="speech">Yapay zekâ seslendirme</option></select></label>
   {mode==="knowledge"?<><label>Arama sorusu <textarea value={query} maxLength={400} onChange={e=>setQuery(e.target.value)} disabled={busy}/></label><label>Metin parçaları (en fazla 8 satır, satır başına 600 karakter) <textarea rows={5} maxLength={4807} value={documents} onChange={e=>setDocuments(e.target.value)} disabled={busy}/></label></>:<label>Seslendirilecek metin (en fazla 600 karakter) <textarea rows={4} maxLength={600} value={speech} onChange={e=>setSpeech(e.target.value)} disabled={busy}/></label>}
   <p>Günlük bütçeden ayrılacak tutar: {mode==="speech"?"$0.10":"$0.002"}. Bu sabit koruma rezervidir, fatura tutarı değildir; otomatik iade yapılmaz.</p>
   <label><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/> Verilerin OpenAI'ye gönderileceğini ve bütçe rezervini kabul ediyorum.</label>
   <button type="button" onClick={()=>void run()} disabled={busy||!consent||(mode==="speech"?!speech.trim():!query.trim()||!documents.trim())}>{busy?"İşleniyor…":mode==="speech"?"Seslendir":"Anlamsal arama yap"}</button>
   {error&&<p role="status">{error}</p>}
   {matches.length>0&&<ol>{matches.map((match,i)=><li key={i}>{match.text} <small>Benzerlik: {match.similarity.toFixed(3)}</small></li>)}</ol>}
   {audio&&<><p>Yapay zekâ tarafından üretilmiş ses</p><audio controls src={audio}/></>}
  </>}
 </div></section>;
}
