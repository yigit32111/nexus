import {Suspense} from "react";
import {AdminOperations} from "../../components/AdminOperations";
import {RouterInsights} from "../../components/RouterInsights";
import CacheCenter from "../../components/CacheCenter";
import PersonalUsage from "../../components/PersonalUsage";
import {chatPerformance} from "../../lib/chat/performance";
import {APP_VERSION} from "../../lib/core/app-version";
import {ReleaseReadiness} from "../../components/ReleaseReadiness";
import {OpenAISpecialTools} from "../../components/OpenAISpecialTools";
import {OpenAIReadiness} from "../../components/OpenAIReadiness";
import {MemoryReadiness} from "../../components/MemoryReadiness";
import {ImageStorageReadiness} from "../../components/ImageStorageReadiness";
import {ImageAssetManagement} from "../../components/ImageAssetManagement";
import Link from "next/link";
import {notFound} from "next/navigation";
import {configured} from "../../lib/billing/server";
import {GiftProAdmin} from "../../components/GiftProAdmin";
import {giftEnabled} from "../../lib/billing/gift-pro";
import {CommercialReadiness} from "../../components/CommercialReadiness";
import {getCoreAdmin,isCoreOwnerId} from "../../lib/core/permissions";
import {createAdminClient} from "../../utils/supabase/admin";
import {NexusLogo} from "../../components/NexusBrand";
import {CostIntelligence} from "../../components/CostIntelligence";
import {utcUsageWindow} from "../../lib/core/cost-intelligence";
export const dynamic="force-dynamic";
export default async function AdminPage(){
  const admin=await getCoreAdmin();
  if(!admin)notFound();
  const db=createAdminClient();
  const now=new Date(),day=now.toISOString().slice(0,10),window=utcUsageWindow(now);
  const [limits,rows,logs,counts,usage]=await Promise.all([
    db.from("nexus_core_limits").select("*").eq("id",true).single(),
    db.from("nexus_core_daily").select("requests,images,reserved_microusd",{count:"exact"}).eq("day",day).limit(10000),
    db.from("nexus_usage_logs").select("id",{count:"exact",head:true}).gte("created_at",day+"T00:00:00Z"),
    db.rpc("nexus_admin_counts"),
    db.from("nexus_usage_logs").select("created_at,model,prompt_tokens,completion_tokens,cost_microusd",{count:"exact"})
      .gte("created_at",window.start).lt("created_at",window.end).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(1000)
  ]);
  if(limits.error||rows.error||logs.error||!limits.data)throw new Error("Yönetim verileri alınamadı");
  const cfg=limits.data,data=rows.data||[];
  const sum=(key:string)=>data.reduce((a,r)=>a+Number((r as Record<string,unknown>)[key]||0),0);
  const usd=(v:number)=>"$"+(v/1e6).toFixed(4);
  const requests=sum("requests"),quota=Number(cfg.global_requests);
  const incomplete=(rows.count??data.length)>data.length;
  const pct=quota>0?Math.max(0,Math.min(100,requests/quota*100)):0;
  return <main className="n51-admin">
    <aside className="n51-nav">
      <Link className="n51-brand" href="/"><NexusLogo size={42}/><div><strong>NEXUS</strong><small>{APP_VERSION} / ADMIN CENTER</small></div></Link>
      <nav aria-label="Yönetim bölümleri"><a href="#overview">Genel bakış</a>{isCoreOwnerId(admin.id)&&<a href="#operations">Servis durumu</a>}<a href="#cost">Kullanım ve maliyet</a><a href="#limits">Kota ve üyelik</a><Link href="/admin/support">Destek talepleri</Link>{isCoreOwnerId(admin.id)&&<Link href="/admin/floorplan">Sistem haritası</Link>}{isCoreOwnerId(admin.id)&&<a href="#release-readiness">{APP_VERSION} yayın hazırlığı</a>}{isCoreOwnerId(admin.id)&&<a href="#commercial-readiness">Satışa hazırlık</a>}</nav>
      <Link className="n51-back" href="/">← NEXUS sohbet</Link>
    </aside>
    <div className="n51-main">
      <header id="overview" className="n51-header"><span className="n51-kicker">NEXUS · {APP_VERSION}</span><h1>Admin Center 4.0</h1><p>{day} UTC · {isCoreOwnerId(admin.id)?"Sistem sahibi":"Yönetici"}</p></header>
      {counts.error||!counts.data?<p className="n51-warning">Genel göstergeler alınamadı.</p>:<div className="n51-grid n51-overview">{Object.entries({
        "Çevrimiçi · son 2 dakika":counts.data.online,
        "Free":counts.data.free,
        "Pro":counts.data.pro,
        "Toplam token · tüm zamanlar":counts.data.tokens
      }).map(([label,value])=><div className="n51-card" key={label}><span>{label}</span><strong>{BigInt(String(value)).toLocaleString("tr-TR")}</strong></div>)}</div>}
      {isCoreOwnerId(admin.id)&&<Suspense fallback={<p role="status">Servis durumu yükleniyor…</p>}><AdminOperations/></Suspense>}
      {usage.error?<section id="cost" className="n51-card"><h2>Kullanım ve maliyet</h2><p role="status">Kullanım kayıtları alınamadı. Veri yok olarak yorumlanmamalıdır.</p></section>:<CostIntelligence rows={usage.data??[]} exactCount={usage.count} now={now}/>}
      <section id="limits" className="n51-section"><div className="n51-section-head"><h2>Kota ve üyelik</h2></div>
        <div className="n51-grid n51-limits">
          <div className="n51-card"><h3>Günlük kota</h3><strong>{requests} / {quota}</strong><span>{incomplete?"Kısmi istek toplamı":"Bugünkü istek"}</span><div className="n51-progress" aria-hidden="true"><div style={{width:pct+"%"}}/></div>
            <small>{incomplete?"Satır limiti: toplam eksik.":requests>=quota?"Genel istek kotası doldu.":"Genel istek kotası kullanılabilir."}</small>
            <p>Rezerve bütçe: {usd(sum("reserved_microusd"))} / {usd(Number(cfg.global_budget_microusd))}</p>
            <small>Rezervasyonlar tahmindir. {rows.count??data.length} kota kullanan kullanıcı · {logs.count??"—"} kullanım kaydı.</small><small>Günlük görsel istekleri: {sum("images")}</small>
          </div>
          <div className="n51-card"><h3>Kullanıcı limitleri</h3><strong>{cfg.user_requests} istek</strong><span>Tahmini bütçe: {usd(Number(cfg.user_budget_microusd))}</span><small>Limitler yetkili Supabase yönetiminden düzenlenir.</small></div>
        </div>
        <div className="n51-card"><h3>Üyelik ve ödeme</h3><p>Ödeme ortamı · {configured()?process.env.NEXUS_BILLING_MODE:"Kapalı"}</p><Link href="/plans">Planlar ve kullanım limitleri</Link></div>
      </section>
      <section className="n51-section"><div className="n51-card"><h2>Destek yönetimi</h2><p>Yardım merkezinden gelen talepleri ayrı destek panelinde incele ve yanıtla.</p><Link href="/admin/support">Destek taleplerini aç →</Link></div></section>
      {isCoreOwnerId(admin.id)&&<ChatHealth/>}
      {isCoreOwnerId(admin.id)&&<RouterInsights now={new Date()} usage={usage.error?null:usage.data} partial={usage.count===null||usage.count!==usage.data?.length}/>}
      {isCoreOwnerId(admin.id)&&<CacheCenter account={admin.id}/>}
      {isCoreOwnerId(admin.id)&&<PersonalUsage account={admin.id} admin/>}
      {isCoreOwnerId(admin.id)&&<ReleaseReadiness/>}
      {isCoreOwnerId(admin.id)&&<OpenAIReadiness/>}
      {isCoreOwnerId(admin.id)&&<ImageStorageReadiness/>}
      {isCoreOwnerId(admin.id)&&<MemoryReadiness/>}
      {isCoreOwnerId(admin.id)&&<ImageAssetManagement/>}
      {isCoreOwnerId(admin.id)&&<section className="n51-section"><div className="n51-card"><h2>Görsel Stüdyosu</h2><p>OpenAI görsel üretimi ayrı kota ve bütçeye tabidir.</p><Link href="/studio/images">Görsel Stüdyosunu aç →</Link></div></section>}
      {isCoreOwnerId(admin.id)&&<OpenAISpecialTools enabled={process.env.NEXUS_OPENAI_SPECIAL_ENABLED==="true"&&Boolean(process.env.OPENAI_API_KEY?.trim())}/>}
      {isCoreOwnerId(admin.id)&&<><CommercialReadiness/><GiftProAdmin enabled={giftEnabled()}/></>}
    </div>
  </main>;
}


function ChatHealth(){
  const stats=chatPerformance.snapshot();
  const ms=(v:number|null)=>v===null?"—":Math.round(v)+" ms";
  return <section className="n51-section"><div className="n51-card">
    <h2>Sohbet performansı</h2>
    <p>{stats.requests} istek · {stats.errors} hata · {stats.cancelled} iptal</p>
    <p>İlk içerik (medyan) {ms(stats.firstTokenMs.p50)} · Toplam süre (P95) {ms(stats.totalMs.p95)}</p>
    <small>Bu sunucu sürecinde tamamlanan son 256 istek. Yeniden başlatıldığında sıfırlanır.</small>
    <a href="?view=performance">Ölçümleri yenile</a>
  </div></section>;
}
