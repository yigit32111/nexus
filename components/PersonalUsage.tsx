"use client";
import {useEffect,useState} from "react";
import {personalApi,notifyConnections} from "../lib/ai/client";
import {failure,messages,names,providers,type ByokFlags as Flags,type Provider,type Connection} from "../lib/ai/types";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import s from "./Personal.module.css";

type Row={day:string;provider:Provider;connection:string|null;model:string;status:string;requests:number;input:number|null;output:number|null;cached:number|null;cost:number|null;unknown:number;elapsed:number;measured:number};
type Data={summary:{rows:Row[];active:number;users:number;attempts:number;verified:number;connections:Record<string,number>|null};flags?:Flags;permitted?:Provider[]};
const usd=(n:number)=>"$"+(n/1e6).toFixed(5);
const week=(day:string)=>{
 const d=new Date(day);
 d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
 return d.toISOString().slice(0,10);
};
function Bars({title,rows,group,cost=false}:{title:string;rows:Row[];group:(row:Row)=>string;cost?:boolean}){
 const map=new Map<string,number>();
 for(const row of rows){
  if(cost&&row.cost===null)continue;
  const key=group(row);map.set(key,(map.get(key)??0)+(cost?row.cost!:row.requests));
 }
 const max=Math.max(1,...map.values());
 return <article className={s.card}><h4>{title}</h4>
 {!map.size&&"—"}
 {[...map].sort(([a],[b])=>b.localeCompare(a)).map(([key,n])=><div className={s.row} key={key}>
  <span>{key}</span><meter aria-label={key} value={n} max={max}/><b>{cost?usd(n):n}</b>
 </div>)}</article>;
}
export default function PersonalUsage({account,admin=false}:{account:string;admin?:boolean}){
 const en=useInterfaceLanguage().language==="en";
 const l=(tr:string,english:string)=>en?english:tr;
 const today=new Date().toISOString().slice(0,10);
 const [from,start]=useState(today.slice(0,7)+"-01"),[to,end]=useState(today);
 const [filters,filter]=useState<Record<string,string>>({});
 const [data,set]=useState<Data>(),[error,fail]=useState(false),[loading,busy]=useState(false);
 const [limits,setLimits]=useState<Connection[]>([]);
 const [notice,announce]=useState("");
 const [revision,refresh]=useState(0);
 useEffect(()=>{
  const control=new AbortController();
  set(undefined);fail(false);
  const path=(admin?"admin":"usage")+"?"+new URLSearchParams({from,to});
  personalApi<Data>(account,path,"GET",undefined,control.signal).then(d=>{if(!control.signal.aborted)set(d);}).catch(()=>{if(!control.signal.aborted)fail(true);});
  if(!admin)personalApi<{connections:Connection[]}>(account,"budget","GET",undefined,control.signal).then(d=>{if(!control.signal.aborted)setLimits(d.connections);}).catch(()=>{});
  return ()=>control.abort();
 },[account,admin,from,to,revision]);
 const summary=data?.summary,flags=data?.flags;
 const dimensions=["provider","model","status","connection"] as const;
 const rows=(summary?.rows??[]).filter(row=>dimensions.every(key=>!filters[key]||row[key]===filters[key]));
 const sum=(fn:(r:Row)=>number|null)=>rows.reduce((n,r)=>n+(fn(r)??0),0);
 const calls=sum(r=>r.requests),ok=sum(r=>r.status==="success"?r.requests:0),pending=sum(r=>r.status==="pending"?r.requests:0);
 const tokens=(key:"input"|"output"|"cached")=>rows.some(r=>r[key]!==null)?sum(r=>r[key]):"—";
 async function change(next:Flags){
  if(!flags||loading)return;
  busy(true);
  announce("");
  try{
   await personalApi(account,"admin","PUT",{...next,expected:flags});
   announce(l("BYOK ayarları kaydedildi.","BYOK settings saved."));
   notifyConnections(account);
  }catch(e){
   const code=failure(e);
   announce(code==="POLICY_CHANGED"?messages[code][en?1:0]:
    l("Değişiklik doğrulanamadı. Güncel izinleri kontrol edin.","Change unconfirmed. Check the latest permissions."));
  }finally{
   window.dispatchEvent(new Event("nexus-admin-updated"));
   refresh(n=>n+1);
   busy(false);
  }
 }
 return <section id={admin?"personal-api":undefined} className={s.panel}>
  <h3>{admin?"Sağlayıcılar ve kullanım":l("Kişisel API Kullanımım","Personal API usage")}</h3>
  <p>{l("Bu değerler NEXUS üzerinden gerçekleştirilen kişisel API kullanımlarının tahmini maliyetlerini gösterir. Kesin ücretlendirme için sağlayıcının faturalandırma panelini kontrol et.","Estimates cover only personal API calls made through NEXUS. Check your provider’s billing dashboard for final charges.")}</p>
  <div className={s.actions}>
   <label>{l("Başlangıç","From")}<input type="date" value={from} max={to} onChange={e=>start(e.target.value)}/></label>
   <label>{l("Bitiş","To")}<input type="date" value={to} min={from} max={today} onChange={e=>end(e.target.value)}/></label>
   {dimensions.map((key,i)=>admin&&key==="connection"?null:<label key={key}>{(en?["Provider","Model","Status","Connection"]:["Sağlayıcı","Model","Durum","Bağlantı"])[i]}
    <select value={filters[key]??""} onChange={e=>filter({...filters,[key]:e.target.value})}><option value="">{l("Tümü","All")}</option>
    {[...new Set(summary?.rows.map(r=>r[key]))].map(v=>v&&<option key={v}>{v}</option>)}</select></label>)}
   <button onClick={()=>refresh(n=>n+1)}>{l("Yenile","Refresh")}</button>
  </div>
  {admin&&notice&&<p role="status">{notice}</p>}
  {error?<p role="alert">{l("Veriler kullanılamıyor. En fazla 93 gün seç.","Data unavailable. Select up to 93 days.")}</p>:!summary?<progress/>:<>
   <div className={s.card}>
    <b>{l("Bugün / bu ay (seçilen aralıkta)","Today / this month in range")} · {sum(r=>r.day===today?r.requests:0)} / {sum(r=>r.day.startsWith(today.slice(0,7))?r.requests:0)}</b>
    <span>{l("Başarılı / hatalı / bekleyen","Successful / failed / pending")} · {ok} / {calls-ok-pending} / {pending}</span>
    <span>{l("Giriş / çıkış / önbellek tokenları","Input / output / cached tokens")} · {tokens("input")} / {tokens("output")} / {tokens("cached")}</span>
    <span>{l("Ortalama","Average")} · {sum(r=>r.measured)?Math.round(sum(r=>r.elapsed)/sum(r=>r.measured))+" ms":"—"}</span>
    <b>{l("Bilinen toplam","Known total")} · {usd(sum(r=>r.cost))} · {sum(r=>r.unknown)} {l("bilinmeyen","unknown")}</b>
    {limits.map(c=><small key={c.id}>{c.label} · {l("Gün / ay / istek","Day / month / request")} · {[c.budget.daily,c.budget.monthly,c.budget.perRequest].map(n=>n===null?"—":usd(n)).join(" / ")}</small>)}
   </div>
   {flags&&admin&&<article className={s.card}>
    <h4>{summary.users} kullanıcı · {summary.active} etkin bağlantı · {summary.verified}/{summary.attempts} doğrulama</h4>
    <p>Kişisel kullanım tutarları tahminleri ve sağlayıcının bildirdiği ücretleri içerir. NEXUS için önlenen model maliyeti ölçülmedi.</p>
    <small>Sunucu izinleri {data?.permitted?.length??0} / {providers.length}. Bir sağlayıcıyı kapatmak yeni istekleri durdurur. Kayıtlı bağlantılar korunur.</small>
    <div className={s.actions}>{(["enabled","accepting"] as const).map(k=><button key={k}
     disabled={loading||!data?.permitted?.length||(k==="accepting"&&!flags.enabled)}
     aria-pressed={flags[k]} onClick={()=>void change({...flags,[k]:!flags[k]})}>
      {k==="enabled"?"BYOK yönetim izni":"Yeni bağlantı izni"} · {flags[k]?"Açık":"Kapalı"}
    </button>)}</div>
    <div className={s.grid}>{providers.map(p=>{
     const permitted=data?.permitted?.includes(p)===true;
     const disabled=flags.disabled.includes(p),subset=rows.filter(r=>r.provider===p&&r.status!=="pending");
     const n=subset.reduce((v,r)=>v+r.requests,0),errors=subset.reduce((v,r)=>v+(r.status==="success"?0:r.requests),0);
     const state=!permitted?"Sunucu izni yok":!flags.enabled?"BYOK kapalı":disabled?"Kapalı":"Açık";
     return <button key={p} disabled={loading||!permitted||!flags.enabled}
      aria-pressed={permitted&&flags.enabled&&!disabled}
      onClick={()=>void change({...flags,disabled:disabled?flags.disabled.filter(k=>k!==p):[...flags.disabled,p]})}>
       {names[p]} · {state}<br/>{summary.connections?.[p]??0} bağlantı · hata {n?(100*errors/n).toFixed(1)+"%":"—"}
     </button>;
    })}</div>
   </article>}
   {!rows.length?<p>{l("Bu dönemde kayıt yok.","No records for this period.")}</p>:<div className={s.grid}>
    <Bars rows={rows} title={l("Günlük","Daily")} group={r=>r.day}/>
    <Bars rows={rows} title={l("Haftalık","Weekly")} group={r=>week(r.day)}/>
    <Bars rows={rows} title={l("Aylık","Monthly")} group={r=>r.day.slice(0,7)}/>
    <Bars rows={rows} title={l("Sağlayıcı","Provider")} group={r=>r.provider}/>
    <Bars rows={rows} title="Model" group={r=>r.model}/>
    <Bars rows={rows} title={l("Model maliyeti","Model cost")} group={r=>r.model} cost/>
   </div>}
  </>}
 </section>;
}
