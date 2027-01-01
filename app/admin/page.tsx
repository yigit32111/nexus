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
import {getCoreAdmin,isCoreOwnerId} from "../../lib/core/permissions";
import {createAdminClient} from "../../utils/supabase/admin";
import {NexusLogo} from "../../components/NexusBrand";
import {CostIntelligence} from "../../components/CostIntelligence";
import {utcUsageWindow} from "../../lib/core/cost-intelligence";
import {LayoutDashboard, ChartColumn, SlidersHorizontal, Headphones, HeartPulse, KeyRound, Library, Wrench, Network, ArrowLeft} from "lucide-react";
import {OperationsRefresh} from "../../components/OperationsRefresh";
import {accountSummary, adminView, dailySummary, sections, type AdminView} from "../../lib/core/admin-dashboard";
import {AdminOverview, DailyLimits} from "./AdminOverview";
import {AdminMenu} from "./AdminMenu";
import "./dashboard.css";

export const dynamic="force-dynamic";
export const metadata={title:"Yönetim paneli | NEXUS AI",robots:{index:false,follow:false}};

const icons = {overview:LayoutDashboard, cost:ChartColumn, limits:SlidersHorizontal, operations:HeartPulse,
  providers:KeyRound, knowledge:Library, settings:Wrench};

export default async function AdminPage({searchParams}:{searchParams:Promise<{view?:string|string[]}>}){
  const admin=await getCoreAdmin();
  if(!admin)notFound();
  const owner=isCoreOwnerId(admin.id);
  const view=adminView((await searchParams).view,owner);
  if(!view)notFound();
  const now=new Date();
  const time=now.toLocaleString("tr-TR",{dateStyle:"long",timeStyle:"short",timeZone:"Europe/Istanbul"});
  function item(key:AdminView){
    const Icon=icons[key];
    return <Link href={key==="overview"?"/admin":"/admin?view="+key} prefetch={false}
      aria-current={key===view?"page":undefined}><Icon size={18}/>{sections[key]}</Link>;
  }
  return <main className="n51-admin admin-hub">
    <aside className="n51-nav">
      <Link className="n51-brand" href="/admin"><NexusLogo size={38} decorative/>
        <div><strong>NEXUS</strong><small>Yönetim paneli</small></div>
      </Link>
      <AdminMenu key={view}>
        {item("overview")}
        {item("cost")}
        {item("limits")}
        <Link href="/admin/support" prefetch={false}><Headphones size={18}/>Destek talepleri</Link>
        {owner && <>
          <span className="admin-group">Sistem sahibi</span>
          {item("operations")}
          {item("providers")}
          {item("knowledge")}
          {item("settings")}
        </>}
        {isCoreOwnerId(admin.id)&&<Link href="/admin/floorplan"><Network size={18}/>Sistem haritası</Link>}
        <Link className="admin-exit" href="/"><ArrowLeft size={18}/>Sohbete dön</Link>
      </AdminMenu>
    </aside>
    <div className="n51-main">
      <header className="n51-header admin-heading">
        <div><span className="n51-kicker">{owner?"Sistem sahibi":"Yönetici"} · v{APP_VERSION}</span>
          <h1>{sections[view]}</h1>
          <p><time dateTime={now.toISOString()}>{time}</time> · Türkiye saati</p>
        </div>
        {(view==="overview"||view==="limits"||view==="cost")&&<OperationsRefresh/>}
      </header>
      <Suspense key={view} fallback={<p className="n51-card" role="status">Bilgiler yükleniyor…</p>}>
        {(view==="overview"||view==="limits")&&<DailyReport now={now} overview={view==="overview"}/>}
        {view==="limits"&&isCoreOwnerId(admin.id)&&<GiftProAdmin enabled={giftEnabled()}/>}
        {view==="cost"&&<UsageReport now={now} owner={owner}/>}
        {view==="operations"&&isCoreOwnerId(admin.id)&&<Suspense fallback={<p role="status">Servis durumu yükleniyor…</p>}><AdminOperations/></Suspense>}
        {view==="operations"&&owner&&<ChatHealth/>}
        {view==="providers"&&owner&&<PersonalUsage account={admin.id} admin/>}
        {view==="knowledge"&&owner&&<CacheCenter account={admin.id}/>}
        {view==="settings"&&owner&&<>
          <p className="n51-note">Kontrol etmek istediğin başlığı aç. Ücret doğurabilecek testler ancak onay verdiğinde başlar.</p>
          <details><summary>Yayın ayarları</summary>{isCoreOwnerId(admin.id)&&<ReleaseReadiness/>}</details>
          <details><summary>OpenAI bağlantısı ve özel araçlar</summary>
            {isCoreOwnerId(admin.id)&&<OpenAIReadiness/>}
            <OpenAISpecialTools enabled={process.env.NEXUS_OPENAI_SPECIAL_ENABLED==="true"&&Boolean(process.env.OPENAI_API_KEY?.trim())}/>
          </details>
          <details><summary>Hafıza</summary>{isCoreOwnerId(admin.id)&&<MemoryReadiness/>}</details>
          <details><summary>Görsel depolama ve kayıt yönetimi</summary>
            {isCoreOwnerId(admin.id)&&<ImageStorageReadiness/>}
            {isCoreOwnerId(admin.id)&&<ImageAssetManagement/>}
          </details>
        </>}
      </Suspense>
    </div>
  </main>;
}

async function DailyReport({now,overview}:{now:Date;overview:boolean}){
  const db=createAdminClient();
  const day=now.toISOString().slice(0,10);
  const [limits,rows,counts,support,logs]=await Promise.all([
    db.from("nexus_core_limits").select("global_requests,global_budget_microusd,user_requests,user_budget_microusd").eq("id",true).single(),
    db.from("nexus_core_daily").select("requests,images,reserved_microusd",{count:"exact"}).eq("day",day).limit(10000),
    overview?db.rpc("nexus_admin_counts"):null,
    overview?db.from("nexus_support_tickets").select("id",{count:"exact",head:true}).in("status",["open","in_progress"]):null,
    overview?null:db.from("nexus_usage_logs").select("id",{count:"exact",head:true}).gte("created_at",day+"T00:00:00Z"),
  ]);
  const daily=limits.error||rows.error?null:dailySummary(limits.data,rows.data,rows.count);
  if(overview)return <AdminOverview daily={daily} accounts={accountSummary(counts?.error?null:counts?.data)}
    tickets={support?.error?null:support?.count??null}/>;
  const live=process.env.NEXT_PUBLIC_PADDLE_ENVIRONMENT==="production"||process.env.NEXUS_BILLING_MODE==="live";
  return <>
    <DailyLimits data={daily} detail/>
    <section className="n51-card"><h2>Bugünün kayıtları</h2>
      <p>Kota kullanan hesaplar · {rows.error?"Bilinmiyor":rows.count?.toLocaleString("tr-TR")??"Bilinmiyor"}</p>
      <p>Kullanım kayıtları · {logs?.error?"Bilinmiyor":logs?.count?.toLocaleString("tr-TR")??"Bilinmiyor"}</p>
      {daily && <p>Görsel istekleri · {daily.partial && "En az "}{daily.images.toLocaleString("tr-TR")}</p>}
    </section>
    <section className="n51-card"><h2>Ödeme ayarları</h2>
      <p>{!configured()?"Ödeme bağlantısı kapalı.":live?"Canlı ödeme yapılandırması seçili.":"Test ortamı seçili."}</p>
      <Link href="/plans">Üyelik planlarına bak →</Link>
    </section>
  </>;
}

async function UsageReport({now,owner}:{now:Date;owner:boolean}){
  const window=utcUsageWindow(now);
  const usage=await createAdminClient().from("nexus_usage_logs").select("created_at,model,prompt_tokens,completion_tokens,cost_microusd",{count:"exact"})
    .gte("created_at",window.start).lt("created_at",window.end).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(1000);
  return <>
    {usage.error?<p role="status" className="n51-warning">Kullanım kayıtlarını alamadık. Raporu yenilemeyi dene.</p>:
      <CostIntelligence rows={usage.data??[]} exactCount={usage.count} now={now}/>}
    {owner&&<RouterInsights now={now} usage={usage.error?null:usage.data} partial={usage.count===null||usage.count!==usage.data?.length}/>}
  </>;
}

function ChatHealth(){
  const stats=chatPerformance.snapshot();
  const ms=(v:number|null)=>v===null?"Ölçüm yok":Math.round(v).toLocaleString("tr-TR")+" ms";
  return <section className="n51-card">
    <h2>Sohbet hızı</h2>
    <p>{stats.requests} istek · {stats.errors} hata · {stats.cancelled} iptal</p>
    <p>İlk yanıt süresi (ortanca) · {ms(stats.firstTokenMs.p50)}</p>
    <p>İsteklerin %95’inin tamamlandığı süre · {ms(stats.totalMs.p95)}</p>
    <small>Bu sunucudaki son 256 istek. Sunucu yeniden başladığında ölçümler sıfırlanır.</small>
  </section>;
}
