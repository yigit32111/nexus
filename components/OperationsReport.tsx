import { names, type Provider } from "../lib/ai/types";
import { OperationsRefresh } from "./OperationsRefresh";
import type { parseOperations } from "../lib/core/admin-operations";

type Report = Pick<NonNullable<ReturnType<typeof parseOperations>>, "events" | "knowledge" | "overdue"> & {
  rates?:{count:number;missing:Provider[];firstExpiry:string|null}; metrics?:{pending:number;dropped:number;failures:number};
  cache: string; accepting: boolean; available: number; total: number;
  router: "active" | "shadow" | "disabled"; compression: boolean;
};
const format = (n: number) => n.toLocaleString("tr-TR");
const modes = { active: "Aktif", shadow: "Deneme modu", disabled: "Kapalı" };

export function OperationsReport({ rates, metrics, events, knowledge, overdue, cache, accepting, available, total, router, compression }: Report) {
  return <section id="operations" className="n51-section" aria-labelledby="operations-title">
    <div className="n51-section-head">
      <h2 id="operations-title">Servis durumu</h2>
      <OperationsRefresh/>
    </div>
    <div className="n51-grid">
      <article className="n51-card">
        <span>İzin verilen API sağlayıcıları</span>
        <strong>{available} / {total}</strong>
        <small>Yeni bağlantılar {available && accepting ? "açık" : "kapalı"}. Canlı sağlayıcı testi yapılmaz.</small>
        {rates!==undefined&&<small>Etkin sağlayıcılar için geçerli fiyat tavanı sayısı · {rates.count}. Doğrulanmamış fiyatla limitli çağrı başlatılmaz.</small>}
        {rates?.firstExpiry&&<small>İlk fiyat geçerlilik sonu · {new Date(rates.firstExpiry).toLocaleString("tr-TR",{timeZone:"UTC"})} UTC</small>}
        {rates&&rates.missing.length>0&&<small>Fiyat tavanı bulunmayan sağlayıcılar · {rates.missing.map(p=>names[p]).join(", ")}</small>}
        <a href="/admin?view=providers">Kişisel API ayarları →</a>
      </article>
      <article className="n51-card">
        <span>Hızlı yanıtlar</span>
        <strong>{cache==="Gölge"?"Deneme modu":cache}</strong>
        <small>{format(knowledge.ready)} geçerli · {format(knowledge.pending)} incelemede · {format(knowledge.quarantined)} karantinada</small>
        {metrics&&<small>Bu süreçte ölçüm yazımı · {metrics.pending} bekliyor · {metrics.failures} hata · {metrics.dropped} kapasite nedeniyle atlandı</small>}
        <a href="/admin?view=knowledge">Bilgi havuzunu incele →</a>
      </article>
      <article className="n51-card">
        <span>Otomatik model seçimi</span>
        <strong>{modes[router]}</strong>
        <small>Bağlam sıkıştırma {compression ? "açık" : "kapalı"}</small>
        {router !== "disabled" && <a href="/admin?view=cost#routing-title">Yönlendirme raporu →</a>}
      </article>
    </div>
    {overdue > 0 && <p role="status" className="n51-warning">
      Son 24 saatte başlayan {format(overdue)} kişisel API isteği beş dakikadan uzun süredir bekliyor. Yeniden denemeden önce sağlayıcı kayıtlarını kontrol edin.
    </p>}
    <div className="n51-card">
      <h3>Kişisel API işlemleri · son 24 saat</h3>
      {events.some(row => row.ok || row.failed) ? <table style={{textAlign:"left",width:"100%",tableLayout:"fixed"}}>
        <thead><tr><th scope="col" style={{width:"48%"}}>İşlem</th><th scope="col">Başarılı</th><th scope="col">Hatalı</th></tr></thead>
        <tbody>{events.map(row => <tr key={row.label}><th scope="row">{row.label}</th>
          <td>{format(row.ok)}</td><td>{format(row.failed)}</td></tr>)}</tbody>
      </table> : <p>Bu dönemde kayıtlı bağlantı veya ayar işlemi yok.</p>}
      <small>Yalnızca denetim kaydına geçen işlemler sayılır. Model çağrıları ve ücretler bu toplama dahil değildir.</small>
    </div>
  </section>;
}
