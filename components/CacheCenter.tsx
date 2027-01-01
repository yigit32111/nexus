"use client";
import { useState } from "react";
import { library, resolveFact, ttl, type Entry } from "../lib/cache/catalog";
type Day = {
  day: string;
  layer: string;
  shadow: boolean;
  n: number;
  mean: number;
  p50: number;
  p95: number;
  tokens: number;
};
type Panel = {
  entries: Entry[];
  versions: Entry[];
  policy: { ttl: Record<string, number>; enabled: boolean; epoch: string };
  health: Record<string, string | boolean>;
  days: Day[] | null;
  votes: { entry: string; version: number; vote: string; n: number }[] | null;
  hits: { entry: string; n: number }[] | null;
};
export default function CacheCenter({ account }: { account: string }) {
  const [data, set] = useState<Panel>(),
    [message, notice] = useState(""),
    [filter, search] = useState(""),
    [draft, edit] = useState<Partial<Entry>>({}),
    [days, range] = useState(1);
  async function run(body?: object) {
    notice("Yükleniyor…");
    try {
      const res = await fetch("/api/cache", {
        method: body ? "POST" : "GET",
        headers: {
          "X-Nexus-Chat-Account": account,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        cache: "no-store",
      });
      if (!res.ok) throw Error();
      if (body) {
        window.dispatchEvent(new Event("nexus-admin-updated"));
        edit({});
        return await run();
      }
      set((await res.json()).data);
      notice("");
    } catch {
      notice(
        "İşlem yapılamadı. Şemayı, yetkinizi ve kayıt sürümünü kontrol edin.",
      );
    }
  }
  const rows = data?.entries ?? [];
  const expired = rows.filter(
    (r) => r.status === "VERIFIED" && Date.parse(r.expires_at) <= Date.now(),
  );
  const daily = (data?.days ?? []).filter(
    (d) =>
      Date.parse(d.day) >=
      Date.parse(new Date().toISOString().slice(0, 10)) - (days - 1) * 86400000,
  );
  const live = daily.filter((d) => !d.shadow && d.layer !== "bypass");
  const count = (a: Day[]) => a.reduce((n, d) => n + d.n, 0);
  const hits = live.filter((d) => d.layer.startsWith("L"));
  const breakdown = (key: "category" | "lang") => {
    const sums = new Map<string, number>();
    for (const h of data?.hits ?? []) {
      const k = rows.find((r) => r.id === h.entry)?.[key] ?? "—";
      sums.set(k, (sums.get(k) ?? 0) + h.n);
    }
    return [...sums].map(([k, n]) => k + " (" + n + ")").join(" · ");
  };
  const selected = resolveFact(draft.question ?? "");
  const label = (id: string) =>
    rows.find((r) => r.id === id)?.question ?? "Arşiv";
  const buttonStyle = {
    padding: 9,
    border: "1px solid #bb964d66",
    borderRadius: 10,
    margin: 3,
    color: "inherit",
    background: "transparent",
  };
  return (
    <section id="knowledge"
      style={{
        padding: 16,
        overflowWrap: "anywhere",
        border: "1px solid #bd995255",
        borderRadius: 18,
      }}
    >
      <h2>Hızlı yanıtlar</h2>
      <p>Doğrulanmış yanıtları ve inceleme bekleyen kayıtları buradan yönetebilirsin.</p>
      <button style={buttonStyle} onClick={() => run()}>
        Aç / Yenile
      </button>
      <span role="status">{message}</span>
      {data && (
        <>
          <h3>Genel bakış · UTC</h3>
          {[1, 7, 30].map((n) => (
            <button
              key={n}
              style={buttonStyle}
              aria-pressed={n === days}
              onClick={() => range(n)}
            >
              {n} gün
            </button>
          ))}
          <p>
            {
              rows.filter(
                (r) =>
                  r.status === "VERIFIED" &&
                  Date.parse(r.expires_at) > Date.now(),
              ).length
            }{" "}
            geçerli · {rows.filter((r) => r.status === "PENDING_REVIEW").length}{" "}
            inceleme · {rows.filter((r) => r.status === "QUARANTINED").length}{" "}
            karantina
          </p>
          <p>
            {count(daily)} istek · {count(hits)} / {count(live)} isabet ·{" "}
            {count(live)
              ? ((100 * count(hits)) / count(live)).toFixed(1) + "%"
              : "—"}{" "}
            ·{" "}
            {count(live)
              ? (
                  live.reduce((n, d) => n + d.n * d.mean, 0) / count(live)
                ).toFixed(1) + " ms"
              : "—"}
          </p>
          <details>
            <summary>Analiz ve maliyet · {days} gün</summary>
            <p>
              Önlenen çıktı tahmini {hits.reduce((n, d) => n + d.tokens, 0)}{" "}
              token · Ücretsiz Auto için brüt 0 USD. Altyapı faturası ve net
              tutar bilinmiyor.
            </p>
            {daily.map((d) => (
              <p key={d.day + d.layer + d.shadow}>
                {d.day} {d.shadow ? "Gölge" : ""} {d.layer}{" "}
                <meter value={d.n} max={count(daily)} /> {d.n} · P50/P95{" "}
                {Math.round(d.p50)}/{Math.round(d.p95)} ms
              </p>
            ))}
            <p>
              Gölge isabeti{" "}
              {count(daily.filter((x) => x.shadow && x.layer.startsWith("L")))}{" "}
              · Model gideri tahmini 0 USD
            </p>
            <p>
              İlk 100 • 30 gün · {breakdown("category")} · {breakdown("lang")}
            </p>
            <h4>En sık kullanılanlar · 30 gün</h4>
            {data.hits?.map((h) => (
              <p key={h.entry}>
                {label(h.entry)} · {h.n}
              </p>
            ))}
          </details>
          <details>
            <summary>Geri bildirim ve inceleme</summary>
            {data.votes?.map((v) => (
              <p key={v.entry + v.version + v.vote}>
                {label(v.entry)} v{v.version} · {v.vote} × {v.n}
              </p>
            ))}
          </details>
          <details>
            <summary>Bilgi havuzu ve sürümler</summary>
            <input
              style={buttonStyle}
              placeholder="Soru, dil, kategori, durum"
              value={filter}
              onChange={(e) => search(e.target.value)}
            />
            {rows
              .filter((r) =>
                [r.question, r.category, r.lang, r.status]
                  .join(" ")
                  .toLowerCase()
                  .includes(filter.toLowerCase()),
              )
              .map((r) => (
                <article key={r.id} style={{ marginBlock: 16 }}>
                  <strong>
                    {r.question} · {r.status} v{r.version}
                  </strong>
                  <p>
                    {r.answer} ·{" "}
                    <a href={r.source} target="_blank" rel="noreferrer">
                      Kaynak
                    </a>{" "}
                    · {r.expires_at?.slice(0, 10)}
                  </p>
                  <button style={buttonStyle} onClick={() => edit(r)}>
                    Düzenle / yeniden indeksle
                  </button>
                  {[
                    "VERIFIED",
                    "REJECTED",
                    "QUARANTINED",
                    "DISABLED",
                    "DELETED",
                  ]
                    .filter(
                      (s) => s !== "VERIFIED" || r.status === "PENDING_REVIEW",
                    )
                    .map((status) => (
                      <button
                        key={status}
                        style={buttonStyle}
                        onClick={() => {
                          if (
                            confirm(
                              status === "VERIFIED"
                                ? "Kaynağı, dili, cevabı ve alternatifleri doğruladınız mı?"
                                : "1 kayıt • " + status + "?",
                            )
                          )
                            run({
                              action: "status",
                              id: r.id,
                              version: r.version,
                              status,
                              reviewed: true,
                            });
                        }}
                      >
                        {status}
                      </button>
                    ))}
                  <details>
                    <summary>Sürümler</summary>
                    {data.versions
                      .filter((v) => v.id === r.id)
                      .map((v) => (
                        <p key={v.version}>
                          v{v.version} {v.status} {v.answer}{" "}
                          {v.status === "VERIFIED" && (
                            <button
                              style={buttonStyle}
                              onClick={() => edit({ ...v, version: r.version })}
                            >
                              İncelemeye geri al
                            </button>
                          )}
                        </p>
                      ))}
                  </details>
                </article>
              ))}
            <h4>Yeni kayıt / değişiklik</h4>
            <p>
              Onaylı sözlükten veya iki basamaklı toplama ve çıkarma
              sorularından seçin. Her kayıt yeniden incelenir.
            </p>
            {library.map((f) => (
              <button
                style={buttonStyle}
                key={f.lang + f.intent}
                onClick={() => edit({ ...f, aliases: [] })}
              >
                {f.question}
              </button>
            ))}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run({ ...draft, action: "save", aliases: draft.aliases ?? [] });
              }}
            >
              {(["question", "answer", "source"] as const).map((k) => (
                <label style={{ display: "block" }} key={k}>
                  {k}
                  <input
                    required
                    style={{ ...buttonStyle, width: "90%" }}
                    value={draft[k] ?? ""}
                    onChange={(e) => edit({ ...draft, [k]: e.target.value })}
                  />
                </label>
              ))}
              {selected && (
                <button
                  style={buttonStyle}
                  type="button"
                  onClick={() => edit({ ...draft, ...selected })}
                >
                  Kanonik cevap ve kaynak öner
                </button>
              )}
              <label>
                Alternatifler (satır başına bir soru)
                <textarea
                  style={buttonStyle}
                  value={draft.aliases?.join("\n") ?? ""}
                  onChange={(e) =>
                    edit({
                      ...draft,
                      aliases: e.target.value ? e.target.value.split("\n") : [],
                    })
                  }
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={!!draft.pinned}
                  onChange={() => edit({ ...draft, pinned: !draft.pinned })}
                />
                L0 sabitle
              </label>
              <button style={buttonStyle}>İncelemeye gönder</button>
              <button
                type="button"
                style={buttonStyle}
                onClick={() => edit({})}
              >
                Temizle
              </button>
            </form>
          </details>
          <details>
            <summary>Semantik arama, sistem sağlığı ve bakım</summary>
            {Object.entries(data.health).map(([k, v]) => (
              <span key={k}>
                {k} · {String(v)}　
              </span>
            ))}
            <button
              style={buttonStyle}
              onClick={() =>
                run({
                  action: "policy",
                  ...data.policy,
                  enabled: !data.policy.enabled,
                })
              }
            >
              {data.policy.enabled ? "Acil durdur" : "DB iznini aç"}
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run({
                  action: "policy",
                  ...data.policy,
                  ttl: Object.fromEntries(
                    [...new FormData(e.currentTarget)].map(([k, v]) => [
                      k,
                      Number(v),
                    ]),
                  ),
                });
              }}
            >
              {Object.entries({ ...ttl, ...data.policy.ttl }).map(([k, n]) => (
                <label key={k}>
                  {k}
                  <input
                    style={buttonStyle}
                    name={k}
                    required
                    type="number"
                    min={1}
                    max={365}
                    defaultValue={n}
                  />
                </label>
              ))}
              <button style={buttonStyle}>TTL günlerini kaydet</button>
            </form>
            {Object.keys(ttl).map((c) => {
              const active = rows.filter(
                (r) => r.category === c && r.status === "VERIFIED",
              );
              return active.length ? (
                <button
                  key={c}
                  style={buttonStyle}
                  onClick={() => {
                    if (
                      confirm(
                        c + " • " + active.length + " kaydı devre dışı bırak?",
                      )
                    )
                      run({
                        action: "category",
                        category: c,
                        expected: Object.fromEntries(
                          active.map((r) => [r.id, r.version]),
                        ),
                      });
                  }}
                >
                  {c} · {active.length} kaydı kapat
                </button>
              ) : null;
            })}
            <p>
              <button
                style={buttonStyle}
                disabled={!expired.length}
                onClick={() => {
                  if (confirm(expired.length + " süresi geçmiş kaydı arşivle?"))
                    run({
                      action: "expire",
                      expected: Object.fromEntries(
                        expired.map((r) => [r.id, r.version]),
                      ),
                    });
                }}
              >
                Süresi geçenleri arşivle ({expired.length})
              </button>
              Süresi geçmiş kayıtlar okuma sırasında elenir. Arşiv temizliği
              sunucu bakım görevidir.
            </p>
          </details>
        </>
      )}
    </section>
  );
}
