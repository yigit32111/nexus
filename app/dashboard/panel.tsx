"use client";
import dynamic from "next/dynamic";
const PersonalUsage=dynamic(()=>import("../../components/PersonalUsage"),{ssr:false});
import {useState,useMemo} from "react";
import Link from "next/link";
import {useRouter,useSearchParams} from "next/navigation";
import {Activity,ArrowRight,BarChart3,Bot,ChartLine,CreditCard,FileText,KeyRound,LayoutDashboard,Menu,MessageSquare,RefreshCw,Search,Settings,Wallet,X,Zap} from "lucide-react";
import {NexusLogo} from "../../components/NexusBrand";
import {dashboardMetrics,ranges,type Range} from "../../lib/core/dashboard-metrics";
import {formatMicrousd,type UsageRecord} from "../../lib/core/cost-intelligence";
import s from "./panel.module.css";
const sections=[
 {id:"overview",name:"Genel bakış",icon:LayoutDashboard},
 {id:"activity",name:"Etkinlik kayıtları",icon:Activity},
 {id:"agents",name:"Agent",icon:Bot},
 {id:"models",name:"Model kullanımı",icon:BarChart3},
 {id:"analytics",name:"Analitik",icon:ChartLine},
 {id:"metrics",name:"Kullanım ve metrikler",icon:Zap},
 {id:"keys",name:"Kişisel API Kullanımım",icon:KeyRound},
 {id:"providers",name:"Sağlayıcı anahtarları",icon:KeyRound},
 {id:"prompts",name:"Prompt kütüphanesi",icon:FileText},
 {id:"settings",name:"Ayarlar",icon:Settings},
 {id:"credits",name:"Krediler",icon:Wallet}
] as const;
type Section=typeof sections[number]["id"];
type WalletState={pro:boolean;monthly:number;extra:number;pending:number}|null;
const labels:Record<Range,string>={1:"1 sa",4:"4 sa",24:"24 sa",168:"7 gün",720:"30 gün"};
const integer=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
const money=(v:number)=>integer(v)?formatMicrousd(BigInt(v)):"—";
const format=(v:bigint|number)=>v.toLocaleString("tr-TR");
const datetime=(v:number)=>new Date(v).toLocaleString("tr-TR",{timeZone:"Europe/Istanbul",dateStyle:"short",timeStyle:"short"});
export function DashboardPanel({account,rows,count,available,now,wallet,initialSection="overview"}:{account:string;rows:UsageRecord[];count:number|null;available:boolean;now:string;wallet:WalletState;initialSection?:"overview"|"credits"|"keys"}){
 const router=useRouter();
 const showPersonal=useSearchParams().get("section")==="keys";
 const [section,setSection]=useState<Section>(showPersonal?"keys":initialSection),[hours,setHours]=useState<Range>(24),[model,setModel]=useState(""),[query,setQuery]=useState(""),[menu,setMenu]=useState(false),[navSearch,setNavSearch]=useState("");
 const data=useMemo(()=>dashboardMetrics(rows,now,hours,model,query),[rows,now,hours,model,query]);
 const names=useMemo(()=>dashboardMetrics(rows,now,720).models.map(m=>m[0]),[rows,now]);
 const partial=count===null||count!==rows.length;
 const max=Math.max(1,...data.buckets.map(b=>b.records));
 const top=data.models[0]?.[0]??"—";
 const credits=wallet&&integer(wallet.monthly)&&integer(wallet.extra)&&integer(wallet.monthly+wallet.extra)?money(wallet.monthly+wallet.extra):"—";
 const choose=(id:Section)=>{setSection(id);setMenu(false);setModel("");setQuery("");};
 const display=(v:string)=>available?v:"—";
 const summary=<div className={s.cards}>
  {[
  ["Kullanılabilir kredi",credits,"Doğrulanmış hesap bakiyesi"],
  ["Kullanım kayıtları",display(format(data.selected.length)),labels[hours]],
  ["Bilinen model maliyeti",display(formatMicrousd(data.cost)),data.unknownCost?data.unknownCost+" kayıtta maliyet bilinmiyor":"Kayıtlı model maliyeti"],
  ["Toplam tasarruf","—","Henüz ölçülmüyor"]
  ].map(([label,value,caption])=><article className={s.card} key={label}><small>{label}</small><strong>{value}</strong><span>{caption}</span></article>)}
 </div>;
 const tokens=<div className={s.tokenStrip}>{[
  ["Giriş tokenları",display(format(data.input))],["Çıkış tokenları",display(format(data.output))],["Önbellek tokenları","—"],["En çok kullanılan model",display(top)]
 ].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>;
 const chart=<section className={s.box}><h2>Kullanım grafiği</h2><p>Seçilen dönemdeki kayıt sayısı · İstanbul saati</p>{available?<><div className={s.chart} role="img" aria-label={data.selected.length+" kullanım kaydı, "+labels[hours]}>{data.buckets.map(b=><div className={s.barSlot} key={b.time} title={datetime(b.time)+": "+b.records}><div className={s.bar} style={{height:(b.records/max*100)+"%"}}/></div>)}</div><div className={s.axis}><span>{datetime(data.buckets[0].time)}</span><span>{datetime(Date.parse(now))}</span></div></>:<p>Veri alınamadı.</p>}</section>;
 const modelList=<section className={s.box}><h2>Model dağılımı</h2><p>Model başına kayıt sayısı</p>{!available?<p>Veri alınamadı.</p>:!data.models.length?<p>Bu dönemde kayıt yok.</p>:data.models.map(([name,n])=><div className={s.modelRow} key={name}><span>{name}</span><b>{format(n)}</b><div className={s.track}><i style={{width:(n/Math.max(1,data.selected.length)*100)+"%"}}/></div></div>)}</section>;
 const filters=<div className={s.filters}><div className={s.ranges} aria-label="Zaman aralığı">{ranges.map(h=><button key={h} aria-pressed={hours===h} onClick={()=>setHours(h)}>{labels[h]}</button>)}</div><select aria-label="Model filtresi" value={model} onChange={e=>setModel(e.target.value)}><option value="">Tüm modeller</option>{names.map(n=><option key={n}>{n}</option>)}</select><label className={s.search}><Search size={16}/><input aria-label="Model ara" placeholder="Model ara..." value={query} onChange={e=>setQuery(e.target.value)}/></label><button className={s.outline} onClick={()=>router.refresh()}><RefreshCw size={15}/> Yenile</button></div>;
 const unavailable=<p className={s.notice} role="status">Kullanım verileri alınamadı. Bu durum sıfır kullanım anlamına gelmez.</p>;
 return <main className={s.shell}>
  {menu&&<button className={s.scrim} aria-label="Menüyü kapat" onClick={()=>setMenu(false)}/>}
  <aside className={s.sidebar+" "+(menu?s.open:"")}><Link href="/" className={s.brand}><NexusLogo size={34} decorative/> NEXUS AI</Link><div className={s.account}>Kişisel çalışma alanı<small>Hesap kapsamı · 6.5</small></div>
  <label className={s.search}><Search size={16}/><input aria-label="Menüde ara" placeholder="Menüde ara..." value={navSearch} onChange={e=>setNavSearch(e.target.value)}/></label>
  <nav aria-label="Kontrol paneli">{sections.filter(x=>x.name.toLocaleLowerCase("tr").includes(navSearch.toLocaleLowerCase("tr"))).map(({id,name,icon:Icon})=><button key={id} aria-current={section===id?"page":undefined} onClick={()=>choose(id)}><Icon size={18}/>{name}</button>)}</nav>
  <div className={s.bottom}><button onClick={()=>choose("credits")}><CreditCard size={18}/><span>Krediler<small>{credits}</small></span></button><Link href="/"><MessageSquare size={18}/> Sohbete dön</Link></div></aside>
  <div className={s.body}><header className={s.top}><button className={s.menu} aria-label={menu?"Menüyü kapat":"Menüyü aç"} aria-expanded={menu} onClick={()=>setMenu(!menu)}>{menu?<X size={20}/>:<Menu size={20}/>}</button><span>Kişisel çalışma alanı</span><Link href="/"><MessageSquare size={16}/> Sohbet</Link></header>
   <div className={s.content}><div className={s.heading}><div><h1>{sections.find(x=>x.id===section)?.name}</h1><p>Hesabına ait kullanım ve çalışma alanı</p></div><Link href="/plans" className={s.primary}>Planlar ve krediler <ArrowRight size={16}/></Link></div>
   {["overview","activity","models","analytics","metrics"].includes(section)&&<>{filters}{!available?unavailable:partial&&<p className={s.notice}>Kısmi veri: son 30 günün en fazla 1.000 kaydı gösteriliyor. Toplamlar eksik olabilir.</p>}{available&&data.unknownTokens>0&&<p className={s.notice}>{data.unknownTokens} kayıtta token bilgisi eksik.</p>}</>}
   {section==="overview"&&<>{summary}{tokens}{chart}<div className={s.split}>{modelList}<section className={s.box}><h2>Hızlı işlemler</h2><div className={s.quick}>{(["activity","models","analytics","keys"] as Section[]).map(id=><button key={id} onClick={()=>choose(id)}>{sections.find(x=>x.id===id)?.name}<ArrowRight size={16}/></button>)}</div></section></div></>}
   {section==="activity"&&<section className={s.box}><h2>Son kayıtlar</h2><p>Yalnızca model, zaman, token ve bilinen maliyet. Sohbet içerikleri ve anahtarlar gösterilmez.</p>{available&&data.selected.length?<div className={s.tableWrap}><table><thead><tr><th>Zaman</th><th>Model</th><th>Giriş</th><th>Çıkış</th><th>Maliyet</th></tr></thead><tbody>{data.selected.slice(0,100).map((r,i)=><tr key={i}><td>{datetime(r.date)}</td><td>{r.model}</td><td>{r.input??"—"}</td><td>{r.output??"—"}</td><td>{r.cost===null?"Bilinmiyor":money(r.cost)}</td></tr>)}</tbody></table><p>En fazla 100 kayıt listelenir.</p></div>:<p>{available?"Seçilen filtrelere uygun kayıt yok.":"Veri alınamadı."}</p>}</section>}
   {section==="models"&&<>{chart}{modelList}</>}
   {section==="analytics"&&<>{summary}{chart}{modelList}</>}
   {section==="metrics"&&<>{tokens}{summary}<section className={s.box}><h2>Ölçüm kapsamı</h2><p>Bu panel kullanım kayıtlarını sayar; tüm API denemelerini, hata oranını veya gecikmeyi ölçmez. Önbellek ve tasarruf metrikleri henüz bağlanmadı.</p></section></>}
   {section==="credits"&&<section className={s.box}><h2>Kişisel bakiye</h2>{wallet?<><p>Aylık hak: {money(wallet.monthly)}</p><p>Ek kredi: {money(wallet.extra)}</p><p>Bekleyen kullanım: {money(wallet.pending)}</p></>:<p>Ödeme yapılandırması veya bakiye doğrulaması mevcut değil.</p>}<Link className={s.outline} href="/plans">Üyelik planlarını görüntüle</Link></section>}
   {section==="agents"&&<section className={s.box}><h2>Agent çalışma alanı</h2><p>Mevcut onaylı görev zincirlerini çalışma alanında kullan. Agent kayıt yönetimi henüz hazır değil.</p><Link className={s.outline} href="/workspace">Çalışma alanını aç</Link></section>}
   {section==="prompts"&&<section className={s.box}><h2>Prompt kütüphanesi</h2><p>Özel prompt koleksiyonları sonraki aşamada eklenecek. Mevcut Gems asistanlarını sohbet ayarlarından yönetebilirsin.</p><Link className={s.outline} href="/">Sohbeti aç</Link></section>}
   {section==="settings"&&<section className={s.box}><h2>Hesap tercihleri</h2><p>Tema, hafıza ve model ayarları mevcut sohbet ekranında yönetilir. Organizasyon ve proje ayrımı henüz desteklenmiyor.</p><Link className={s.outline} href="/">Sohbet ayarlarına dön</Link></section>}
   {(section==="keys"||section==="providers")&&<PersonalUsage key={account} account={account}/>}
   <footer className={s.footer}>NEXUS Control Panel · Kişisel kullanım görünümü · Veri zamanı: {datetime(Date.parse(now))}</footer></div>
  </div>
 </main>
}
