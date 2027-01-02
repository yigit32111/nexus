"use client";
import ContributionReview from "./ContributionReview";
import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarDays, Check, Pencil, Plus, RefreshCw } from "lucide-react";
import { library, resolveFact, ttl, type Entry } from "../lib/cache/catalog";
import {
  manualDraft,
  manualKey,
  manualModel,
  renderAnswer,
  yearExample,
  yearToken,
} from "../lib/cache/manual";
import { preferenceKey, quickOptions } from "../lib/cache/preferences";
import { cacheAccess } from "../lib/core/admin-operations";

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
  policy: {
    ttl: Record<string, number>;
    enabled: boolean;
    epoch: string;
    manual_audience?: "owner" | "all";
  };
  health: Record<string, string | boolean>;
  days: Day[] | null;
  votes: { entry: string; version: number; vote: string; n: number }[] | null;
  hits: { entry: string; n: number }[] | null;
};
const categories: Record<string, string> = {
  manual: "Kendi yanıtlarım",
  math: "Matematik",
  language: "Dil",
  vocabulary: "Kelime",
  science: "Bilim",
  history: "Tarih",
  geography: "Coğrafya",
  culture: "Kültür",
  programming: "Programlama",
  greeting: "Selamlama",
};
const labels: Record<string, string> = {
  DRAFT: "Taslak",
  PENDING_REVIEW: "Onay bekliyor",
  VERIFIED: "Onaylı",
  EXPIRED: "Süresi doldu",
  DISABLED: "Kapalı",
  QUARANTINED: "İncelemeye alındı",
  REJECTED: "Reddedildi",
  DELETED: "Silindi",
};
const actions: Record<string, string> = {
  VERIFIED: "Onayla",
  DISABLED: "Kapat",
  QUARANTINED: "İncelemeye al",
  REJECTED: "Reddet",
  DELETED: "Sil",
};
const votes: Record<string, string> = {
  helpful: "Faydalı",
  unhelpful: "Faydasız",
  wrong: "Yanlış",
  irrelevant: "İlgisiz",
  stale: "Güncel değil",
};
const empty: Partial<Entry> = { model: manualModel, lang: "tr", question: "", answer: "", aliases: [] };
function alternatives(draft: Partial<Entry>) {
  return (draft.aliases ?? []).map((a) => a.trim()).filter(Boolean);
}
function date(iso: string) {
  return new Date(iso).toLocaleDateString("tr-TR", { dateStyle: "medium", timeZone: "Europe/Istanbul" });
}

export default function CacheCenter({ account }: { account: string }) {
  const [data, set] = useState<Panel>();
  const [busy, loading] = useState(false);
  const [message, notice] = useState("");
  const [filter, search] = useState("");
  const [group, choose] = useState("all");
  const [draft, edit] = useState<Partial<Entry>>(empty);
  const [days, range] = useState(7);
  const editor = useRef<HTMLInputElement>(null);
  const reply = useRef<HTMLTextAreaElement>(null);
  const sequence = useRef(0);
  const run = useCallback(
    async (body?: object, success = "", reset = false) => {
      const request = ++sequence.current;
      loading(true);
      notice("");
      const headers = { "X-Nexus-Chat-Account": account, "Content-Type": "application/json" };
      let saved = false;
      try {
        if (body) {
          const result = await fetch("/api/cache", { method: "POST", headers, body: JSON.stringify(body) });
          if (!result.ok) {
            const detail = (await result.json().catch(() => null))?.error;
            throw Error(
              detail && detail !== "invalid"
                ? detail
                : result.status === 409
                  ? "Kayıt değişmiş olabilir. Listeyi yenile ve tekrar dene."
                  : result.status === 429
                    ? "Çok fazla işlem yapıldı. Bir dakika sonra tekrar dene."
                    : "Kaydedilemedi. Alanları ve yetkini kontrol et.",
            );
          }
          if (request !== sequence.current) return;
          saved = true;
          window.dispatchEvent(new Event("nexus-admin-updated"));
          if (reset) {
            edit(empty);
            choose("all");
            search("");
          }
        }
        const res = await fetch("/api/cache", { headers, cache: "no-store" });
        if (!res.ok) throw Error("Liste alınamadı. Yeniden dene.");
        const panel = await res.json();
        if (request === sequence.current) {
          set(panel.data);
          notice(success);
        }
      } catch (err) {
        if (request === sequence.current)
          notice(
            saved
              ? "Kaydedildi. Güncel liste için yenile."
              : err instanceof Error
                ? err.message
                : "Bağlantı kurulamadı.",
          );
      } finally {
        if (request === sequence.current) loading(false);
      }
    },
    [account],
  );
  useEffect(() => {
    void run();
    return () => {
      sequence.current++;
    };
  }, [run]);
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    const sync = (event?: StorageEvent) => {
      if (!event?.key || event.key === preferenceKey(account)) setFresh(quickOptions(account).fresh);
    };
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [account]);
  const rows = (data?.entries ?? []).filter((r) => r.status !== "DELETED");
  const manual = draft.model === manualModel;
  const answer = draft.answer ?? "";
  const checked = manualDraft({ ...draft, aliases: alternatives(draft) });
  const collision =
    manual &&
    checked.value &&
    rows.find(
      (r) =>
        r.model === manualModel &&
        r.id !== draft.id &&
        [r.question, ...r.aliases].some((a) => checked.value.manual_keys.includes(manualKey(a))),
    );
  const selected = resolveFact(draft.question ?? "");
  const expires = (r: Entry) => {
    const maxAge = data?.policy.ttl[r.category] ?? ttl[r.category];
    return Math.min(Date.parse(r.expires_at), Date.parse(r.verified_at) + maxAge * 86400000);
  };
  const status = (r: Entry) => {
    return r.status === "VERIFIED" && expires(r) <= Date.now() ? "EXPIRED" : r.status;
  };
  const copies = rows.filter((r) => r.model === manualModel && r.id !== draft.id && status(r) === "VERIFIED");
  const visible = rows.filter(
    (r) =>
      (group === "all" ||
        (group === "manual" && r.model === manualModel) ||
        (group === "catalog" && r.model !== manualModel) ||
        group === status(r)) &&
      [r.question, r.answer, ...r.aliases, categories[r.category], labels[status(r)], r.lang]
        .join(" ")
        .toLocaleLowerCase("tr")
        .includes(filter.trim().toLocaleLowerCase("tr")),
  );
  function open(record: Partial<Entry>) {
    notice("");
    edit(record);
    editor.current?.focus();
    editor.current?.scrollIntoView({ block: "center" });
  }
  function insertYear() {
    const input = reply.current;
    if (!input) return;
    const pos = input.selectionStart;
    const next = answer.slice(0, pos) + yearToken + answer.slice(input.selectionEnd);
    if (next.length > 1500) return;
    edit({ ...draft, answer: next });
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(pos + yearToken.length, pos + yearToken.length);
    });
  }
  function save(publish: boolean) {
    const aliases = alternatives(draft);
    if (!manual) {
      if (!selected) return;
      void run(
        {
          action: "save",
          id: draft.id,
          version: draft.version,
          question: selected.question,
          answer: selected.answer,
          source: selected.source,
          pinned: !!draft.pinned,
          aliases,
        },
        "Sözlük kaydı onay bekliyor.",
        true,
      );
      return;
    }
    if (!checked.value || collision) return;
    if (
      publish &&
      !confirm(
        "Bu cevabı ve soru yazımlarını kontrol ettin mi? Onayladığında uygun sohbetlerde kullanılabilir.",
      )
    )
      return;
    if (
      !publish &&
      draft.status === "VERIFIED" &&
      !confirm("Taslak kaydedilirse bu yanıt tekrar onaylanana kadar kullanılmaz. Devam edilsin mi?")
    )
      return;
    void run(
      {
        action: "saveManual",
        question: draft.question,
        answer,
        aliases,
        lang: draft.lang,
        id: draft.id,
        version: draft.version,
        publish,
        reviewed: publish,
      },
      publish ? "Yanıt onaylandı." : "Taslak kaydedildi. Onaylamak için kaydı düzenle.",
      true,
    );
  }
  const daily = (data?.days ?? []).filter(
    (d) => Date.parse(d.day) >= Date.parse(new Date().toISOString().slice(0, 10)) - (days - 1) * 86400000,
  );
  const live = daily.filter((d) => !d.shadow && d.layer !== "bypass");
  const count = (list: Day[]) => list.reduce((n, d) => n + d.n, 0);
  const hits = live.filter((d) => d.layer.startsWith("L"));
  const rowLabel = (id: string) => rows.find((r) => r.id === id)?.question ?? "Arşiv";
  const expired = rows.filter((r) => r.status === "VERIFIED" && Date.parse(r.expires_at) <= Date.now());
  const ready = rows.filter((r) => status(r) === "VERIFIED").length;
  const manualReady = rows.filter((r) => r.model === manualModel && status(r) === "VERIFIED").length;
  const audience = data?.policy.manual_audience;
  const stage =
    data && cacheAccess(String(data.health.stage), data.policy.enabled && !!data.health.global, ready - manualReady);
  function changeAudience(next: "owner" | "all") {
    if (!data || busy || next === audience) return;
    if (
      next === "all" &&
      !confirm("Mevcut ve gelecekteki tüm onaylı yanıtların, yayın açıkken oturum açmış herkese gösterilsin mi?")
    )
      return;
    void run(
      { action: "manualAudience", audience: next, epoch: data.policy.epoch },
      next === "all" ? "Tüm kullanıcılar seçildi." : "Sadece ben seçildi.",
    );
  }
  return (
    <section id="knowledge" className="quick-admin" aria-busy={busy}>
      <section className="n51-card" aria-labelledby="qa-audience">
        <div className="qa-line">
          <div>
            <h2 id="qa-audience">Yanıtlarımı kimler görebilir?</h2>
            {data && (
              <p>
                Kendi yazdığın {manualReady} geçerli yanıt · {data.policy.enabled ? "Yayın açık" : "Yayın durduruldu"}
              </p>
            )}
          </div>
          <button type="button" disabled={busy} onClick={() => run()}>
            <RefreshCw size={15} />
            Yenile
          </button>
        </div>
        {audience === "owner" || audience === "all" ? (
          <>
            <div className="qa-buttons" role="group" aria-labelledby="qa-audience">
              {(["owner", "all"] as const).map((value) => (
                <button
                  type="button"
                  key={value}
                  disabled={busy}
                  aria-pressed={audience === value}
                  onClick={() => changeAudience(value)}
                >
                  {audience === value && <Check size={16} aria-hidden="true" />}
                  {value === "owner" ? "Sadece ben" : "Tüm kullanıcılar"}
                </button>
              ))}
            </div>
            <p>
              {!data?.policy.enabled
                ? "Yayın durduruldu. Yayına tekrar izin verene kadar hiç kimse hazır yanıt almaz."
                : audience === "all"
                  ? "Oturum açan herkes normal sohbette, tüm Nexus modellerinde ve hafıza açıkken de yanıtlarını otomatik alır."
                  : "Yanıtlarını yalnızca kendi hesabında, tüm Nexus modellerinde ve hafıza açıkken de görebilirsin."}
            </p>
            <small>
              Son mesaj kayıtlı soruyla veya alternatiflerinden biriyle eşleşirse model çağrılmaz ve kredi harcanmaz.
              Bu seçim kaynaklı sözlüğü ve kullanıcı katkılarını etkilemez.
            </small>
            {fresh && <small>Bu cihazda “Her zaman yeni cevap oluştur” açık. Kendi yanıtlarını denemek için bu tercihi kapat.</small>}
          </>
        ) : (
          <p>{busy ? "Yükleniyor…" : "Yayın kapsamı okunamadı. Ayarları yenile."}</p>
        )}
      </section>
      <ContributionReview key={account} account={account}/>
      <div role="status" className="qa-notice">
        {message}
      </div>
      {data && (
        <>
          <form
            className="n51-card qa-editor"
            onSubmit={(event) => {
              event.preventDefault();
              save(false);
            }}
          >
            <div className="qa-line">
              <h2>{draft.id ? "Yanıtı düzenle" : "Yeni soru ekle"}</h2>
              <button type="button" disabled={busy} onClick={() => open({ ...empty, ...yearExample })}>
                <CalendarDays size={16} />
                Yıl örneğini kullan
              </button>
            </div>
            <fieldset disabled={busy} className="qa-fields">
              <div className="qa-write">
                <div className="qa-buttons" role="group" aria-label="Yanıt kaynağı">
                  <button type="button" aria-pressed={manual} onClick={() => !manual && open(empty)}>
                    Kendi yanıtım
                  </button>
                  <button
                    type="button"
                    aria-pressed={!manual}
                    onClick={() => manual && open({ model: "concept-1" })}
                  >
                    Kaynaklı sözlük
                  </button>
                </div>
                {!manual && (
                  <label>
                    Hazır sorular
                    <select
                      value={library.some((f) => f.question === draft.question) ? draft.question : ""}
                      onChange={(e) => {
                        const f = library.find((v) => v.question === e.target.value);
                        const existing =
                          f &&
                          rows.find(
                            (r) => r.model !== manualModel && r.intent === f.intent && r.lang === f.lang,
                          );
                        edit(existing ?? { model: "concept-1", ...f, aliases: [] });
                      }}
                    >
                      <option value="">Sözlükten seç veya aşağıya işlem yaz</option>
                      {library.map((f) => (
                        <option key={f.lang + f.intent}>{f.question}</option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  Soru
                  <input
                    ref={editor}
                    required
                    maxLength={180}
                    value={draft.question ?? ""}
                    placeholder={manual ? "Şu an hangi yıldayız?" : "5 + 5 kaçtır?"}
                    onChange={(e) => edit({ ...draft, question: e.target.value })}
                  />
                </label>
                {manual ? (
                  <>
                    {!!copies.length && (
                      <label>
                        Hazır cevap kullan
                        <select
                          value=""
                          onChange={(event) => {
                            const copy = copies.find((r) => r.id === event.target.value);
                            if (copy) edit({ ...draft, answer: copy.answer, lang: copy.lang });
                          }}
                        >
                          <option value="">Kayıtlı cevabı kopyala (isteğe bağlı)</option>
                          {copies.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.question} · {renderAnswer(r.answer).slice(0, 80)}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <label>
                      Cevap
                      <textarea
                        ref={reply}
                        rows={4}
                        required
                        maxLength={1500}
                        value={answer}
                        placeholder="Kullanıcının göreceği cevabı yaz."
                        onChange={(e) => edit({ ...draft, answer: e.target.value })}
                      />
                    </label>
                    <div className="qa-buttons">
                      <button
                        type="button"
                        disabled={answer.length + yearToken.length > 1500}
                        onClick={insertYear}
                      >
                        <Plus size={15} />
                        Güncel yılı ekle
                      </button>
                      <small>Yıl, Türkiye saatine göre otomatik değişir.</small>
                    </div>
                  </>
                ) : (
                  <>
                    <small>
                      {selected
                        ? "Cevap ve kaynak seçtiğin kayıttan alınır."
                        : "Sözlükten bir soru seç veya iki basamaklı toplama ya da çıkarma işlemi gir."}
                    </small>
                    <label className="qa-pin">
                      <input
                        type="checkbox"
                        checked={!!draft.pinned}
                        onChange={(e) => edit({ ...draft, pinned: e.target.checked })}
                      />
                      Hızlı erişime sabitle
                    </label>
                  </>
                )}
                <label>
                  Diğer soru yazımları <small>İsteğe bağlı · Her satıra bir tane, en fazla 10</small>
                  <textarea
                    rows={3}
                    value={draft.aliases?.join("\n") ?? ""}
                    placeholder={manual ? "Şuan hangi yıldayız?" : ""}
                    onChange={(e) => edit({ ...draft, aliases: e.target.value.split("\n") })}
                  />
                </label>
              </div>
              <div className="qa-preview">
                <h3>Sohbet önizlemesi</h3>
                <p className="qa-question">{draft.question || "Soru burada görünecek."}</p>
                <b>NEXUS</b>
                <p className="qa-answer">
                  {manual
                    ? renderAnswer(answer) || "Cevabın burada görünecek."
                    : (selected?.answer ?? "Bir soru seç.")}
                </p>
                {!manual && selected && (
                  <a href={selected.source} target="_blank" rel="noreferrer">
                    Kaynağı incele
                  </a>
                )}
                <small>
                  {manual
                    ? "Kaynak gerekmez. Sadece kaydettiğin soru ve diğer yazımları eşleşir."
                    : "Bu kayıt için sözlükteki kaynak ve cevap korunur."}
                </small>
                {manual && (
                  <label>
                    Yanıt dili
                    <select
                      value={draft.lang ?? "tr"}
                      onChange={(e) => edit({ ...draft, lang: e.target.value === "en" ? "en" : "tr" })}
                    >
                      <option value="tr">Türkçe</option>
                      <option value="en">İngilizce</option>
                    </select>
                  </label>
                )}
                {manual &&
                  checked.value &&
                  [checked.value.question, ...checked.value.aliases].some((q) => resolveFact(q)) && (
                    <small>Bu yazımda kendi cevabın kaynaklı sözlüğün önüne geçer.</small>
                  )}
                {manual && answer && draft.question && checked.error && <p role="alert">{checked.error}</p>}
                {collision && (
                  <p role="alert">
                    Bu soru zaten kayıtlı.{" "}
                    <button type="button" onClick={() => open(collision)}>
                      Mevcut kaydı düzenle
                    </button>
                  </p>
                )}
              </div>
            </fieldset>
            <div className="qa-buttons">
              {manual && (
                <button
                  type="button"
                  className="qa-main"
                  disabled={busy || !checked.value || !!collision}
                  onClick={() => save(true)}
                >
                  <Check size={17} />
                  Onayla ve yayımla
                </button>
              )}
              <button type="submit" disabled={busy || (manual ? !checked.value || !!collision : !selected)}>
                {manual ? "Taslak kaydet" : "İncelemeye gönder"}
              </button>
              <button type="button" disabled={busy} onClick={() => open(empty)}>
                {draft.id ? "Vazgeç" : "Temizle"}
              </button>
            </div>
            <small>
              Kişisel bilgi ekleme. “Her zaman yeni cevap oluştur” tercihi ve yeniden oluşturma hazır yanıtları atlar.
            </small>
          </form>
          <section className="n51-card">
            <div className="qa-line">
              <h2>Kayıtlı yanıtlar ({visible.length})</h2>
              <span>
                {ready} onaylı · {rows.filter((r) => r.status === "PENDING_REVIEW").length} onay bekliyor
              </span>
            </div>
            <div className="qa-search">
              <input
                type="search"
                aria-label="Kayıtlarda ara"
                placeholder="Soru veya cevap ara"
                value={filter}
                onChange={(e) => search(e.target.value)}
              />
              <select aria-label="Kayıtları filtrele" value={group} onChange={(e) => choose(e.target.value)}>
                <option value="all">Tüm kayıtlar</option>
                <option value="manual">Kendi yanıtlarım</option>
                <option value="catalog">Kaynaklı sözlük</option>
                {Object.entries(labels)
                  .filter(([k]) => k !== "DELETED")
                  .map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
              </select>
            </div>
            {!visible.length && <p>{rows.length ? "Aramana uygun kayıt yok." : "Henüz soru eklenmedi."}</p>}
            {visible.map((r) => {
              const own = r.model === manualModel;
              const title = status(r);
              const history = data.versions?.filter((v) => v.id === r.id) ?? [];
              const n = data.hits?.find((h) => h.entry === r.id)?.n;
              return (
                <article className="qa-record" key={r.id}>
                  <div className="qa-line">
                    <h3>{r.question}</h3>
                    <span className="qa-state" data-on={title === "VERIFIED"}>
                      {labels[title]}
                    </span>
                  </div>
                  <p className="qa-answer">{own ? renderAnswer(r.answer) : r.answer}</p>
                  <small>
                    {own ? (
                      "Kendi yanıtım"
                    ) : (
                      <a href={r.source} target="_blank" rel="noreferrer">
                        Kaynağı aç
                      </a>
                    )}{" "}
                    · {r.lang === "en" ? "İngilizce" : "Türkçe"}
                    {r.expires_at && r.status === "VERIFIED"
                      ? " · Son geçerlilik " + date(new Date(expires(r)).toISOString())
                      : ""}
                    {n ? " · Son 30 günde " + n + " kullanım" : ""}
                  </small>
                  {!!r.aliases.length && <small>Diğer yazımlar · {r.aliases.join(" · ")}</small>}
                  <div className="qa-buttons">
                    <button disabled={busy} onClick={() => open(r)}>
                      <Pencil size={14} />
                      {own && r.status !== "VERIFIED" ? "Düzenle ve onayla" : "Düzenle"}
                    </button>
                    {Object.entries(actions)
                      .filter(
                        ([s]) =>
                          s !== r.status &&
                          (s !== "VERIFIED" || (!own && r.status === "PENDING_REVIEW")) &&
                          (s !== "QUARANTINED" || r.status === "VERIFIED") &&
                          (s !== "REJECTED" || r.status === "PENDING_REVIEW") &&
                          (s !== "DISABLED" || r.status === "VERIFIED"),
                      )
                      .map(([s, name]) => (
                        <button
                          key={s}
                          disabled={busy}
                          onClick={() => {
                            if (
                              confirm(
                                s === "VERIFIED"
                                  ? "Cevabı, alternatifleri ve kaynağı kontrol ettin mi?"
                                  : r.question + " — " + name + " işlemi uygulansın mı?",
                              )
                            )
                              void run(
                                { action: "status", id: r.id, version: r.version, status: s, reviewed: true },
                                "Kayıt güncellendi.",
                                draft.id === r.id,
                              );
                          }}
                        >
                          {name}
                        </button>
                      ))}
                  </div>
                  {!!history.length && (
                    <details>
                      <summary>Önceki sürümler</summary>
                      {history.map((v) => (
                        <p key={v.version}>
                          v{v.version} · {labels[v.status]} · {v.answer}{" "}
                          {v.status === "VERIFIED" && (
                            <button
                              disabled={busy}
                              onClick={() => open({ ...v, version: r.version, status: r.status })}
                            >
                              Düzenleyiciye al
                            </button>
                          )}
                        </p>
                      ))}
                    </details>
                  )}
                </article>
              );
            })}
          </section>
          <details>
            <summary>Kullanım istatistikleri</summary>
            <div className="n51-card">
              <h3>Genel bakış · UTC</h3>
              <div className="qa-buttons">
                {[1, 7, 30].map((n) => (
                  <button key={n} aria-pressed={days === n} onClick={() => range(n)}>
                    {n} gün
                  </button>
                ))}
              </div>
              <p>
                {count(live)} uygun isteğin {count(hits)} tanesi hazır yanıtla karşılandı.{" "}
                {count(live) > 0 &&
                  "Oran %" +
                    ((count(hits) * 100) / count(live)).toFixed(1) +
                    " · Ortalama kontrol süresi " +
                    (live.reduce((n, d) => n + d.n * d.mean, 0) / count(live)).toFixed(1) +
                    " ms"}
              </p>
              <p>
                Tahmini çıktı tasarrufu {hits.reduce((n, d) => n + d.tokens, 0)} token. Ücretsiz Auto
                kullanımı doğrudan model maliyeti oluşturmaz.
              </p>
              <small>
                {count(daily.filter((d) => d.shadow && d.layer.startsWith("L")))} deneme eşleşmesi ·{" "}
                {count(daily)} toplam istek
              </small>
              <h3>En sık kullanılanlar · Son 30 gün</h3>
              {data.hits?.length ? (
                data.hits.map((h) => (
                  <p key={h.entry}>
                    {rowLabel(h.entry)} · {h.n}
                  </p>
                ))
              ) : (
                <p>Henüz kullanım yok.</p>
              )}
              <h3>Geri bildirimler</h3>
              {data.votes?.length ? (
                data.votes.map((v) => (
                  <p key={v.entry + v.version + v.vote}>
                    {rowLabel(v.entry)} · v{v.version} · {votes[v.vote]} × {v.n}
                  </p>
                ))
              ) : (
                <p>Henüz geri bildirim yok.</p>
              )}
              <details>
                <summary>Günlük ölçümler</summary>
                {daily.map((d) => (
                  <p key={d.day + d.layer + d.shadow}>
                    {d.day} {d.shadow ? "Deneme" : ""} {d.layer} · {d.n} istek · P50/P95 {Math.round(d.p50)}/
                    {Math.round(d.p95)} ms
                  </p>
                ))}
              </details>
            </div>
          </details>
          <details>
            <summary>Yayın ayarları ve bakım</summary>
            <div className="n51-card">
              <h3>Hızlı yanıtlar · {data.policy.enabled ? "İzin açık" : "Durduruldu"}</h3>
              <p>
                Yayını durdurursan hem kendi yanıtların hem de kaynaklı sözlük devre dışı kalır.
                Kayıtların ve kapsam seçimin korunur.
              </p>
              <div>
                <button
                  disabled={busy}
                  onClick={() => {
                    if (confirm("Tüm hızlı yanıtların yayın ayarını değiştirmek istiyor musun?"))
                      void run(
                        { action: "policy", ...data.policy, enabled: !data.policy.enabled },
                        "Yayın ayarı kaydedildi.",
                      );
                  }}
                >
                  {data.policy.enabled ? "Yayını durdur" : "Yayına izin ver"}
                </button>
              </div>
              <p>
                Kaynaklı sözlük · {stage === "Gölge" ? "Deneme modu" : stage} · Anlamsal eşleşme ·{" "}
                {data.health.semantic ? "Açık" : "Kapalı"} · Redis ·{" "}
                {data.health.redis ? "Bağlı" : "Kullanılmıyor"} · Vektör araması ·{" "}
                {data.health.vector ? "Hazır" : "Kullanılamıyor"} · Ölçümler ·{" "}
                {data.health.analytics ? "Açık" : "Kapalı"}
              </p>
              <h3>Yanıtların geçerlilik süresi</h3>
              <p>
                Süresi dolan cevaplar tekrar onaylanana kadar kullanılmaz. Süre uzatmak eski kayıtları
                otomatik yenilemez.
              </p>
              <form
                key={data.policy.epoch}
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(
                    {
                      action: "policy",
                      ...data.policy,
                      ttl: Object.fromEntries(
                        [...new FormData(e.currentTarget)].map(([k, v]) => [k, Number(v)]),
                      ),
                    },
                    "Süreler kaydedildi.",
                  );
                }}
              >
                <div className="qa-ttl">
                  {Object.entries({ ...ttl, ...data.policy.ttl }).map(([k, n]) => (
                    <label key={k}>
                      {categories[k]} (gün)
                      <input name={k} required type="number" min={1} max={365} defaultValue={n} />
                    </label>
                  ))}
                </div>
                <button disabled={busy}>Süreleri kaydet</button>
              </form>
              <details>
                <summary>Toplu işlemler</summary>
                <div className="qa-buttons">
                  {Object.keys(ttl).map((c) => {
                    const active = rows.filter((r) => r.category === c && r.status === "VERIFIED");
                    return active.length ? (
                      <button
                        key={c}
                        disabled={busy}
                        onClick={() => {
                          if (confirm(categories[c] + " · " + active.length + " kaydı kapat?"))
                            void run(
                              {
                                action: "category",
                                category: c,
                                expected: Object.fromEntries(active.map((r) => [r.id, r.version])),
                              },
                              "Kayıtlar kapatıldı.",
                            );
                        }}
                      >
                        {categories[c]} · {active.length} kaydı kapat
                      </button>
                    ) : null;
                  })}
                  <button
                    disabled={busy || !expired.length}
                    onClick={() => {
                      if (confirm(expired.length + " süresi dolmuş kaydı arşivle?"))
                        void run(
                          {
                            action: "expire",
                            expected: Object.fromEntries(expired.map((r) => [r.id, r.version])),
                          },
                          "Kayıtlar arşivlendi.",
                        );
                    }}
                  >
                    Süresi geçenleri arşivle ({expired.length})
                  </button>
                </div>
              </details>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
