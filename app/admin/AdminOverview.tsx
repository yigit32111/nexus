import Link from "next/link";
import {ArrowUpRight, CircleHelp, Users, Activity, Gem, Coins, MessagesSquare} from "lucide-react";
import type {accountSummary, dailySummary} from "../../lib/core/admin-dashboard";
import {proportionalPercent} from "../../lib/core/cost-intelligence";

const number = (n: bigint | number) => n.toLocaleString("tr-TR");
const currency = (n: bigint) => number(n / BigInt(1000000)) + "," +
  (n % BigInt(1000000)).toString().padStart(6,"0").replace(/0{1,4}$/, "") + " USD";
type Daily = ReturnType<typeof dailySummary>;

function Meter({title,used,limit,money=false,partial}: {
  title:string; used:bigint; limit:bigint; money?:boolean; partial:boolean;
}) {
  const pct = proportionalPercent(used,limit);
  const display = money ? currency : number;
  const exhausted = used >= limit;
  return <div className="admin-meter">
    <div><b>{title}</b><span>{partial ? "Kısmi veri" : exhausted ? "Sınır doldu" : "%"+number(pct)}</span></div>
    <div className="n51-progress" aria-hidden="true"><div style={{width:pct+"%"}}/></div>
    <p>{partial && "En az "}{display(used)} / {display(limit)}</p>
  </div>;
}

export function DailyLimits({data,detail=false}:{data:Daily;detail?:boolean}) {
  if (!data) return <p className="n51-warning" role="status">Günlük kotayı okuyamadık. Kalan haklar şu an bilinmiyor.</p>;
  const {requests, reserved, cap, budget, partial, remaining} = data;
  return <section className="n51-section" aria-labelledby="daily-title">
    <div className="n51-card admin-quota">
      <div className="n51-section-head">
        <h2 id="daily-title">Bugünkü kullanım</h2>
        {!detail && <Link href="/admin?view=limits">Kota ayrıntıları <ArrowUpRight size={15}/></Link>}
      </div>
      <div className="n51-grid n51-limits">
        <Meter title="İstek sayısı" used={requests} limit={cap} partial={partial}/>
        <Meter title="Ayrılan bütçe" used={reserved} limit={budget} money partial={partial}/>
      </div>
      {remaining===null ? <p className="n51-warning" role="status">Bazı kayıtlar eksik olabilir. Kalan kota hesaplanamadı.</p> :
        <p className="admin-remaining">{remaining===BigInt(0) ? "Günlük istek sınırına ulaşıldı." :
          "İstek kotasında "+number(remaining)+" hak kaldı."} {reserved>=budget && "Günlük bütçe sınırına ulaşıldı."}</p>}
      <small>Limitler her gün Türkiye saatiyle 03.00’te yenilenir. Ayrılan bütçe, istekler için ayrılan tahmini tutardır. Kesin harcamayı sağlayıcı faturasından kontrol et.</small>
    </div>
    {detail && <div className="n51-card">
      <h2>Kişi başına günlük sınır</h2>
      <p>{number(data.perUser)} istek · {currency(data.perBudget)}</p>
      <small>Bu sınırlar Supabase üzerinden yetkili yönetici tarafından düzenlenir.</small>
    </div>}
  </section>;
}

export function AdminOverview({accounts, daily, tickets}:{
  accounts:ReturnType<typeof accountSummary>; daily:Daily; tickets:number|null;
}) {
  return <>
    {accounts ? <section aria-label="Hesap özeti" className="n51-grid n51-overview">
      <article className="n51-card"><span><Users/>Toplam hesap</span><strong>{number(accounts.total)}</strong><small>Silinen hesaplar hariç</small></article>
      <article className="n51-card"><span><Activity/>Çevrimiçi</span><strong>{number(accounts.online)}</strong><small>Son 2 dakika</small></article>
      <article className="n51-card"><span><Gem/>Ücretli üyelik</span><strong>{number(accounts.paid)}</strong><small>{number(accounts.other)} hesapta ücretli üyelik yok</small></article>
      <article className="n51-card"><span><Coins/>Toplam token</span><strong>{number(accounts.tokens)}</strong><small>Tüm zamanlar · girdi ve yanıt</small></article>
    </section> : <p className="n51-warning" role="status">Hesap sayılarını alamadık. Raporu yenilemeyi dene.</p>}
    <DailyLimits data={daily}/>
    <section aria-label="Hızlı erişim" className="n51-grid n51-limits">
      <Link className="n51-card admin-shortcut" href="/admin/support" prefetch={false}>
        <MessagesSquare/><h2>Destek talepleri</h2><ArrowUpRight/>
        <p>{tickets===null ? "Talep sayısı alınamadı. Listeyi aç." : tickets===0 ? "Açık talep yok." : number(tickets)+" açık veya işlemde olan talep"}</p>
      </Link>
      <Link className="n51-card admin-shortcut" href="/admin?view=cost" prefetch={false}>
        <CircleHelp/><h2>Hangi model ne kadar tuttu?</h2><ArrowUpRight/>
        <p>Son 7 günün kullanımını ve bildirilen maliyetleri incele.</p>
      </Link>
    </section>
  </>;
}
