"use client";
import { useEffect, useState } from "react";

const tabs = { pending: "Onay bekleyenler", approved: "Yayımlananlar", quarantined: "Tekrar incele" };
type Status = keyof typeof tabs;
type Entry = {
  id: string;
  model_id: string;
  category: string;
  question: string;
  answer: string;
  status: Status;
  expected?: number;
  hits: number;
  occurrences: number;
  version: number;
  created_at: string;
  expires_at: string;
};
type Decision = "approve" | "reject" | "remove";
const categories: Record<string, string> = {
  science: "Bilim",
  math: "Matematik",
  geography: "Coğrafya",
  history: "Tarih",
  programming: "Yazılım",
  vocabulary: "Sözlük",
  language: "Dil",
};
const date = (s: string) => new Date(s).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" });

export default function ContributionReview({ account }: { account: string }) {
  const [status, setStatus] = useState<Status>("pending");
  const [page, setPage] = useState(0);
  const [refresh, reload] = useState(0);
  const [list, setList] = useState<{ entries: Entry[]; count: number }>();
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setList(undefined);
    fetch("/api/cache?scope=review&status=" + status + "&page=" + page, {
      headers: { "X-Nexus-Chat-Account": account },
      cache: "no-store",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const { data } = await r.json();
        if (!Array.isArray(data?.entries)) throw Error();
        if (!controller.signal.aborted) {
          if (!data.entries.length && page > 0) setPage(page - 1);
          else setList(data);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setNotice("Katkılar yüklenemedi. Listeyi yenile.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [account, status, page, refresh]);

  async function decide(row: Entry, decision: Decision, answer?: string) {
    const approve = decision === "approve";
    const prompt = approve
      ? "Doğruluğu ve kişisel bilgi içermediğini kontrol ettin mi? Bu yanıtı " +
        row.model_id +
        " modelinde aynı soruyu soran herkese yayımla."
      : decision === "remove"
        ? "Bu yanıtı yayından kaldırıp silmek istiyor musun?"
        : "Bu öneriyi reddedip silmek istiyor musun?";
    if (busy || !window.confirm(prompt)) return;
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/cache", {
        method: "POST",
        signal: AbortSignal.timeout(8000),
        headers: { "Content-Type": "application/json", "X-Nexus-Chat-Account": account },
        body: JSON.stringify({
          action: "reviewContribution",
          decision,
          reviewed: approve,
          id: row.id,
          version: row.version,
          answer,
        }),
      });
      if (response.status === 409) setNotice("Kayıt değişti veya izin geri çekildi. Liste yenilendi.");
      else if (!response.ok) {
        setNotice((await response.json()).error || "İşlem tamamlanamadı. Listeyi yenile.");
        return;
      } else
        setNotice(
          approve
            ? "Yanıt onaylandı · " + row.model_id
            : decision === "reject"
              ? "Öneri silindi."
              : "Yanıt yayından kaldırıldı.",
        );
      reload((n) => n + 1);
    } catch {
      setNotice("İşlem doğrulanamadı. Listeyi yenile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="n51-card" aria-labelledby="contributions" aria-busy={busy}>
      <div className="qa-line">
        <div>
          <h2 id="contributions">Kullanıcı katkıları</h2>
          <p>
            Yalnızca izin verenlerin uygun ilk soruları. Onaylanan yanıt aynı modelde tam eşleşmeyle
            sunulur. Auto, seçtiği modeli kullanır.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setNotice("");
            reload((n) => n + 1);
          }}
        >
          Katkıları yenile
        </button>
      </div>
      <div className="qa-buttons" role="group" aria-label="Katkı durumu">
        {(Object.keys(tabs) as Status[]).map((tab) => (
          <button
            type="button"
            key={tab}
            disabled={busy}
            aria-pressed={status === tab}
            onClick={() => {
              setNotice("");
              setStatus(tab);
              setPage(0);
            }}
          >
            {tabs[tab]}
            {status === tab && list ? " · " + list.count : ""}
          </button>
        ))}
      </div>
      <small>
        Üç farklı hesap bir yanıtı yanlış veya güncelliğini yitirmiş olarak işaretlerse yayın durur.
        Tekrar inceleyip düzeltebilirsin.
      </small>
      <div role="status" className="qa-notice">
        {notice || (busy ? "Yükleniyor…" : "")}
      </div>
      {list && !list.count && <p>Bu listede katkı yok.</p>}
      {list?.entries.map((row) => (
        <article key={row.id + ":" + row.version} className="qa-record">
          <div className="qa-line">
            <strong>{row.model_id}</strong>
            <span className="qa-state">{categories[row.category] ?? row.category}</span>
          </div>
          <small>
            {date(row.created_at)} · {row.occurrences} öneri · {row.hits} eşleşme · Son geçerlilik{" "}
            {date(row.expires_at)}
          </small>
          <h3>{row.question}</h3>
          {status === "approved" ? (
            <>
              <p className="qa-answer">{row.answer}</p>
              <button type="button" disabled={busy} onClick={() => decide(row, "remove")}>
                Yayından kaldır ve sil
              </button>
            </>
          ) : (
            <form
              className="qa-write"
              onSubmit={(e) => {
                e.preventDefault();
                void decide(row, "approve", String(new FormData(e.currentTarget).get("answer")));
              }}
            >
              <label>
                İncelenecek yanıt
                <textarea
                  rows={4}
                  required
                  maxLength={1500}
                  disabled={busy}
                  name="answer"
                  defaultValue={row.answer}
                />
              </label>
              {row.expected !== undefined && (
                <small>
                  Hesaplanan sonuç <strong>{row.expected}</strong> · Sadece sonucu veya doğru eşitliği
                  yaz.
                </small>
              )}
              <div className="qa-buttons">
                <button className="qa-main" type="submit" disabled={busy}>
                  Bu modelde yayımla
                </button>
                <button type="button" disabled={busy} onClick={() => decide(row, "reject")}>
                  Reddet ve sil
                </button>
              </div>
            </form>
          )}
        </article>
      ))}
      {list && list.count > 10 && (
        <div className="qa-buttons">
          <button type="button" disabled={busy || !page} onClick={() => setPage(page - 1)}>
            Önceki sayfa
          </button>
          <span>
            {page + 1} / {Math.ceil(list.count / 10)}
          </span>
          <button
            type="button"
            disabled={busy || (page + 1) * 10 >= list.count}
            onClick={() => setPage(page + 1)}
          >
            Sonraki sayfa
          </button>
        </div>
      )}
    </section>
  );
}
