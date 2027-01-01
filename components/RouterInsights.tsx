import { routingSnapshot } from "../lib/core/routing-window";
import {
  formatMicrousd,
  unitEconomics,
  type UsageRecord,
} from "../lib/core/cost-intelligence";

const ms = (value: number | null) =>
  value === null ? "—" : Math.round(value) + " ms";
const cost = (value: bigint | null) =>
  value === null ? "—" : formatMicrousd(value);
export function RouterInsights({
  usage,
  now,
  partial,
}: {
  usage: UsageRecord[] | null;
  now: Date;
  partial: boolean;
}) {
  const { mode, models, prices } = routingSnapshot(now.getTime());
  if (mode === "disabled") return null;
  const costs = usage ? unitEconomics(usage, now) : [];
  const sum = (key: "comparisons" | "changed" | "savedBytes" | "fallbacks") =>
    models.reduce((total, m) => total + m[key], 0);
  return (
    <section className="n51-section" aria-labelledby="routing-title">
      <div className="n51-section-head">
        <h2 id="routing-title">Otomatik model seçimi</h2>
        <span>{mode === "shadow" ? "Deneme modu" : "Aktif"}</span>
      </div>
      <p className="n51-note">
        Bu sunucu sürecinde son 15 dakika, model başına son 64 gözlem. Hızlı
        yanıtlar ve kişisel API çağrıları hariç.
      </p>
      <div className="n51-grid">
        <div className="n51-card">
          <span>Farklı model seçimi</span>
          <strong>
            {sum("changed")} / {sum("comparisons")}
          </strong>
          <small>Auto karşılaştırmaları</small>
        </div>
        <div className="n51-card">
          <span>Alternatif denemeler</span>
          <strong>{sum("fallbacks")}</strong>
        </div>
        <div className="n51-card">
          <span>Geçmişte azaltılan veri</span>
          <strong>{sum("savedBytes").toLocaleString("tr-TR")} B</strong>
          <small>Toplam sıkıştırma, UTF-8</small>
        </div>
      </div>
      <div className="n51-card">
        <h3>Model sağlığı</h3>
        {!models.length && <p>Henüz gözlem yok.</p>}
        {models.map((m) => (
          <details key={m.id}>
            <summary>
              {m.id} · {m.failures} sorun / {m.count} deneme
            </summary>
            <p>
              İlk içerik P50 / P95 / en uzun · {ms(m.first.p50)} / {ms(m.first.p95)} / {ms(m.first.max)} (
              {m.first.count})
            </p>
            <p>
              Gövde P50 / P95 / en uzun · {ms(m.total.p50)} / {ms(m.total.p95)} / {ms(m.total.max)} (
              {m.total.count})
            </p>
            <p>
              Bilinen maliyet ·{" "}
              {m.known ? formatMicrousd(BigInt(m.microUsd)) : "—"} ({m.known}/
              {m.count})
            </p>
          </details>
        ))}
      </div>
      <div className="n51-card">
        <h3>Cost Intelligence 2.0</h3>
        <p>
          7 UTC günü · {partial ? "Kısmi veri" : "Kayıtlı kullanım"}. Birim
          maliyetler yalnız fiyatı ve geçerli token sayısı olan kayıtlardan
          türetilir. Token değerleri tahmin içerebilir.
        </p>
        {!costs.length && (
          <p>{usage ? "Uygun kayıt yok." : "Veri alınamadı."}</p>
        )}
        {costs.slice(0, 20).map((r) => (
          <details key={r.model}>
            <summary>
              {r.model} · {cost(r.perMillion)} / milyon toplam token{" "}
              {r.unexpected ? "⚠ Ücretsiz etikette maliyet görüldü" : ""}
            </summary>
            <p>
              Çağrı ortalaması {cost(r.perCall)} · {r.count} ölçüm · {r.zero}{" "}
              sıfır maliyetli · {r.excluded} dışlanan
            </p>
          </details>
        ))}
        <details>
          <summary>Güncel katalog · {prices?.revision ?? "Henüz yok"}</summary>
          <p>
            Milyon metin tokenı başına girdi ve çıktı fiyatları (USD). Geçmiş
            maliyetler bu fiyatlarla yeniden hesaplanmaz.
          </p>
          {prices?.rows.map((r) => (
            <p key={r.model}>
              {r.model} · {r.input} / {r.output}
            </p>
          ))}
        </details>
      </div>
    </section>
  );
}
