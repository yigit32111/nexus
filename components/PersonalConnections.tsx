"use client";
import {useEffect,useRef,useState} from "react";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {identity,names,providers,personalTarget,failure,messages,type Provider,type Connection,type Budget} from "../lib/ai/types";
import {notifyConnections,personalApi} from "../lib/ai/client";
import s from "./Personal.module.css";

const links:Record<Provider,string>={
 openai:"https://platform.openai.com/api-keys",anthropic:"https://platform.claude.com/settings/keys",
 gemini:"https://aistudio.google.com/apikey",openrouter:"https://openrouter.ai/settings/keys",
 llmgateway:"https://llmgateway.io/dashboard",groq:"https://console.groq.com/keys",deepseek:"https://platform.deepseek.com/api_keys",
 mistral:"https://console.mistral.ai/api-keys",xai:"https://console.x.ai/",together:"https://api.together.ai/settings/api-keys",
 fireworks:"https://app.fireworks.ai/settings/users/api-keys",cohere:"https://dashboard.cohere.com/api-keys",
};
type State={defaultModel:string;connections:Connection[];enabled:Provider[];accepting:boolean};
type Stats={summary:{rows:{provider:Provider;requests:number;cost:number|null;unknown:number}[]}};
type Submit=(path:string,method:string,body?:object,onSaved?:()=>void)=>Promise<void>;
function Limits({row,submit,busy,en}:{row:Connection;submit:Submit;busy:boolean;en:boolean}){
 const b=row.budget;
 return <details><summary>{en?"Spending limits":"Harcama sınırları"} · USD</summary>
 <form onSubmit={event=>{
  event.preventDefault();
  const form=new FormData(event.currentTarget);
  const amount=(key:string)=>form.get(key)?Math.round(Number(form.get(key))*1e6):null;
  const budget:Budget={daily:amount("daily"),monthly:amount("monthly"),perRequest:amount("perRequest"),
   threshold:Number(form.get("threshold")) as Budget["threshold"],paused:form.has("paused")};
  void submit("budget","PUT",{connection:row.id,budget});
 }}>
 {(["daily","monthly","perRequest"] as const).map((k,i)=><label key={k}>
  {(en?["Daily","Monthly","Per request"]:["Günlük","Aylık","İstek başına"])[i]}
  <input name={k} type="number" min="0" max="1000000" step="0.000001" placeholder={en?"No limit":"Sınırsız"} defaultValue={b[k]===null?"":b[k]/1e6}/>
 </label>)}
 <label>{en?"Warning":"Uyarı"}<select name="threshold" defaultValue={b.threshold}>{[50,75,90,100].map(n=><option key={n} value={n}>{n}%</option>)}</select></label>
 <label><input name="paused" type="checkbox" defaultChecked={b.paused}/>{en?"Pause":"Kullanımı durdur"}</label>
 <small>{en?"Only NEXUS requests. Limits block calls without a reviewed price.":"Yalnızca NEXUS istekleri. Limit varsa doğrulanmış fiyat olmadan çağrı yapılmaz."}</small>
 <button disabled={busy}>{en?"Save limits":"Limitleri kaydet"}</button>
 </form></details>;
}
function KeyDialog({provider,row,close,submit,busy,en,error}:{provider:Provider;row?:Connection;close:()=>void;submit:Submit;busy:boolean;en:boolean;error:string}){
 const dialog=useRef<HTMLDialogElement>(null);
 const field=useRef<HTMLInputElement>(null);
 const [show,setShow]=useState(false);
 useEffect(()=>{
  const node=dialog.current!,input=field.current!;
  node.showModal();input.focus();
  return ()=>{input.value="";node.close();};
 },[]);
 return <dialog className={s.dialog} ref={dialog} aria-labelledby="personal-title" onKeyDown={e=>e.stopPropagation()} onCancel={e=>{e.preventDefault();if(!busy)close();}}>
  <h4 id="personal-title"><span className={s.mark}>{names[provider].slice(0,2)}</span>{names[provider]}</h4>
  <p>{en?"Your provider bills you directly. The key is encrypted on the server. Validation reads metadata without generating text.":"Ücreti doğrudan sağlayıcın alır. Anahtar sunucuda şifrelenir. Doğrulama metin üretmeden katalog bilgilerini okur."}</p>
  <a href={links[provider]} target="_blank" rel="noreferrer">{en?"Get a key from the provider":"Sağlayıcıdan API anahtarı al"} ↗</a>
  <form autoComplete="off" onSubmit={e=>{
   e.preventDefault();
   const input=field.current!;
   const key=input.value;input.value="";setShow(false);
   const label=String(new FormData(e.currentTarget).get("label"));
   void submit(row?"connections/"+row.id+"/rotate":"connections","POST",{provider,key,label});
  }}>
   <label>{en?"Connection name":"Bağlantı adı"}<input name="label" required maxLength={60} defaultValue={row?.label??names[provider]}/></label>
   <label>API Key<input ref={field} type={show?"text":"password"} required autoComplete="new-password" spellCheck={false} autoCapitalize="none" minLength={12} maxLength={1024}/></label>
   <button type="button" aria-pressed={show} onClick={()=>setShow(!show)}>{en?(show?"Hide":"Show"):(show?"Gizle":"Göster")}</button>
   {error&&<p role="alert">{error}</p>}
   <button className={s.primary} disabled={busy}>{busy?(en?"Validating…":"Doğrulanıyor…"):(en?"Verify connection":"Bağlantıyı doğrula")}</button>
   <button type="button" disabled={busy} onClick={close}>{en?"Cancel":"İptal"}</button>
  </form>
 </dialog>;
}
export default function PersonalConnections({account,selected,choose}:{account:string;selected:string;choose:(id:string)=>void}){
 const en=useInterfaceLanguage().language==="en";
 const l=(tr:string,english:string)=>en?english:tr;
 const [data,setData]=useState<State>();
 const [stats,setStats]=useState<Stats["summary"]["rows"]>();
 const [modal,setModal]=useState<Provider>();
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [busy,setBusy]=useState(false);
 const flight=useRef<AbortController|null>(null);
 async function load(signal:AbortSignal){
  const [state,usage]=await Promise.all([personalApi<State>(account,"connections","GET",undefined,signal),
   personalApi<Stats>(account,"usage","GET",undefined,signal).catch(()=>null)]);
  if(signal.aborted)return;
  setData(state);setStats(usage?.summary.rows);
 }
 useEffect(()=>{
  const control=new AbortController();
  flight.current=control;
  void load(control.signal).catch(()=>{if(!control.signal.aborted)setError(messages.CONNECTION_DISABLED[en?1:0]);});
  return ()=>flight.current?.abort();
 },[account,en]);
 const submit:Submit=async(path,method,body,onSaved)=>{
  if(busy)return;
  flight.current?.abort();
  const control=new AbortController();flight.current=control;
  setBusy(true);setError("");setNotice("");
  try{
   await personalApi(account,path,method,body,control.signal);
   if(control.signal.aborted)return;
   onSaved?.();
   notifyConnections(account);
   setNotice(modal?names[modal]+l(" bağlantısı doğrulandı. Kişisel modeller model menüsünde."," verified. Personal models are in the model menu."):l("Kaydedildi.","Saved."));
   setModal(undefined);
   await load(control.signal);
  }catch(e){
   if(!control.signal.aborted){setError(messages[failure(e)][en?1:0]);notifyConnections(account);}
  }finally{if(!control.signal.aborted)setBusy(false);}
 };
 const rows=data?.connections??[];
 const active=rows.filter(r=>r.enabled&&r.status==="CONNECTED"&&data?.enabled.includes(r.provider));
 const cost=stats?.reduce((sum,r)=>sum+(r.cost??0),0);
 const saved=data?.defaultModel??"auto";
 const target=personalTarget(saved);
 return <section className={s.panel} aria-busy={busy}>
  <p>{l("Kendi yapay zekâ API anahtarlarını bağlayarak kişisel modellerini NEXUS üzerinden kullanabilirsin. Model kullanım ücretleri doğrudan ilgili sağlayıcının hesabına yansır. NEXUS ek komisyon almaz.","Connect your own API keys to use personal models. Providers bill you directly. NEXUS takes no commission.")}</p>
  <small>{l("Şimdilik yalnızca metin sohbeti. Dosya, araç ve özel hafıza aktarılmaz.","Text chat only. No files, tools or private memory are transferred.")}</small>
  {notice&&<p role="status">{notice}</p>}{error&&!modal&&<p role="alert">{error}</p>}
  {!data&&!error&&<div className={s.card} role="status">{l("Bağlantılar yükleniyor…","Loading connections…")}<progress/></div>}
  {data&&<>
  <div className={s.card}>
   <strong>{active.length} {l("sağlayıcı","providers")} · {active.reduce((n,r)=>n+r.models.length,0)} {l("model","models")}</strong>
   <span>{l("Bu ay tahmini","Month estimate")} · {cost===undefined?"—":"$"+(cost/1e6).toFixed(4)} {stats?.some(r=>r.unknown>0)&&l("+ bilinmeyen","+ unknown")}</span>
   <span>{l("Varsayılan","Default")} · {target?names[target.provider]+" / "+target.model:"NEXUS Auto"}</span>
   {selected!==saved&&<small>{l("Sohbetteki geçerli seçim farklı.","The current chat selection differs.")}</small>}
   <a href="/dashboard?section=keys">{l("Kişisel API Kullanımım","Personal API usage")} ↗</a>
  </div>
  {!rows.length&&<small>{l("Henüz bağlantı yok.","No connections yet.")}</small>}
  <div className={s.grid}>{providers.map(p=>{
   const row=rows.find(r=>r.provider===p),allowed=data.enabled.includes(p);
   const path="connections/"+row?.id;
   const status=!allowed||row&&!row.enabled?l("Devre dışı","Disabled"):!row?l("Bağlı değil","Disconnected"):row.status==="CONNECTED"?l("Bağlı","Connected"):l("Doğrulama gerekli","Recheck key");
   return <article key={p} className={s.card}>
    <h4><span className={s.mark}>{names[p].slice(0,2)}</span>{names[p]} <small>{status}</small></h4>
    {row?<><span>{row.label} · ••••••••{row.last_four}</span>
     <small>{row.models.length} {l("model","models")} · {new Date(row.verified_at).toLocaleString(en?"en-US":"tr-TR")} · {stats?.filter(r=>r.provider===p).reduce((n,r)=>n+Number(r.requests),0)??"—"} {l("istek","requests")}</small>
     <div className={s.actions}>
      {(["test","refresh"] as const).map((op,i)=><button key={op} disabled={busy||!allowed||!row.enabled} onClick={()=>void submit(path+"/"+op,"POST",{})}>{i?l("Modelleri yenile","Refresh models"):l("Test et","Test")}</button>)}
      <button disabled={busy||!allowed||!row.enabled} onClick={()=>{setError("");setModal(p);}}>{l("Anahtarı değiştir","Rotate key")}</button>
      <button disabled={busy} onClick={()=>void submit(path,"PATCH",{enabled:!row.enabled})}>{row.enabled?l("Devre dışı bırak","Disable"):l("Etkinleştir","Enable")}</button>
      <button disabled={busy} onClick={()=>{if(confirm(names[p]+l(" bağlantısı kaldırılsın mı?"," — remove connection?")))void submit(path,"DELETE");}}>{l("Kaldır","Remove")}</button>
     </div>
     {active.includes(row)&&<label>{l("Varsayılan model","Default model")}<select disabled={busy} value={target?.id===row.id?saved:""} onChange={e=>{const model=e.target.value||"auto";void submit("preferences","PUT",{model},()=>{setData({...data,defaultModel:model});choose(model);});}}>
      <option value="">{l("Kişisel model seç","Choose a personal model")}</option>
      {row.models.map(m=><option key={m.id} value={identity(row,m.id)}>{m.id} · {m.ceiling?`$${m.ceiling.input} / $${m.ceiling.output} `+l("giriş/çıkış, 1M token","in/out per 1M tokens"):l("Fiyat doğrulanmadı","Unverified price")}</option>)}
     </select></label>}
     <Limits row={row} busy={busy} submit={submit} en={en}/>
    </>:<><small>{l("Kişisel metin modelleri","Personal text models")}</small><button className={s.primary} disabled={busy||!allowed||!data.accepting} onClick={()=>{setError("");setModal(p);}}>{l("Bağlan","Connect")}</button></>}
   </article>;
  })}</div></>}
  {modal&&<KeyDialog provider={modal} row={rows.find(r=>r.provider===modal)} en={en} close={()=>setModal(undefined)} busy={busy} submit={submit} error={error}/>}
 </section>;
}
