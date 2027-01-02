"use client";
import { useEffect, useRef, useState } from "react";

type Decision = { enabled: boolean; revision: string | null; prompt: boolean };
const path = "/api/cache?scope=consent";

export default function ContributionConsent({
  account,
  en,
  first = false,
}: {
  account: string;
  en: boolean;
  first?: boolean;
}) {
  const [current, setCurrent] = useState<Decision>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [later, setLater] = useState(false);
  const [retry, reload] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const show = first && current?.prompt && !later;
  useEffect(() => {
    const controller = new AbortController();
    const refresh = () => reload((n) => n + 1);
    window.addEventListener("nexus-consent", refresh);
    fetch(path, {
      cache: "no-store",
      headers: { "X-Nexus-Chat-Account": account },
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
    })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const { data } = await response.json();
        if (typeof data?.enabled !== "boolean") throw Error();
        if (!controller.signal.aborted) {
          setCurrent(data);
          setError(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => {
      controller.abort();
      window.removeEventListener("nexus-consent", refresh);
    };
  }, [account, retry]);
  useEffect(() => {
    const el = dialog.current;
    if (show && el) {
      el.showModal();
      return () => el.close();
    }
  }, [show]);

  async function decide(enabled: boolean) {
    if (!current || busy) return;
    if (
      !enabled &&
      current.enabled &&
      !window.confirm(
        en
          ? "Remove your pending and published contributions and stop sharing?"
          : "Paylaşımı durdurup bekleyen ve yayımlanan katkılarını havuzdan silmek istiyor musun?",
      )
    )
      return;
    setBusy(true);
    try {
      const response = await fetch(path, {
        method: "POST",
        signal: AbortSignal.timeout(8000),
        headers: { "Content-Type": "application/json", "X-Nexus-Chat-Account": account },
        body: JSON.stringify({
          action: "contributionConsent",
          noticeVersion: 1,
          revision: current.revision,
          enabled,
        }),
      });
      if (!response.ok) throw Error();
      const { data } = await response.json();
      if (data?.enabled !== enabled || !data.revision) throw Error();
      setCurrent(data);
      setError(false);
      window.dispatchEvent(new Event("nexus-consent"));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  if (first && !show) return null;
  const text = (tr: string, english: string) => (en ? english : tr);
  const actions = { display: "flex", gap: 10, flexWrap: "wrap" as const };
  const button = {
    minHeight: 44,
    flex: "1 1 140px",
    border: "1px solid var(--line, #888)",
    borderRadius: 12,
    padding: "10px 14px",
    background: "var(--panel-2, #272c36)",
    color: "var(--text, white)",
    fontWeight: 600,
    cursor: "pointer",
  };
  const title = first ? "contribution-first" : "contribution-settings";
  const content = (
    <section aria-labelledby={title} style={{ lineHeight: 1.48, fontSize: 14, overflowWrap: "anywhere" }}>
      <h3 id={title} style={{ fontSize: 19, margin: "12px 0" }}>
        {text("Yanıt havuzuna katkı", "Contribute to shared answers")}
      </h3>
      <p>
        {text(
          "İzin verirsen bundan sonraki normal sohbetlerde matematik ve genel bilgi gibi uygun ilk soruları, tamamlanan yanıtı ve kullanılan modeli yönetici incelemesine göndeririz.",
          "If you agree, we send eligible first questions in future regular chats, such as math and general knowledge, along with the completed answer and model to an administrator for review.",
        )}
      </p>
      <p>
        {text(
          "Yönetici yanıtı düzenleyebilir. Onaylarsa aynı soruyu aynı modele soran herkes yanıtı görebilir. Adın, e-postan, dosyaların, hafızan, geçici sohbetlerin ve sohbet geçmişin bu incelemeye gönderilmez.",
          "The administrator can edit the answer. Once approved, anyone asking the same model the same question can see it. We exclude your name, email, files, memory, temporary chats and chat history from review.",
        )}
      </p>
      <p>
        {text(
          "İznini ve katkılarını hesabına bağlarız. Ayarlar → Genel → Hızlı yanıtlar bölümünden iznini geri çektiğinde bekleyen ve yayımlanan katkılarını havuzdan sileriz. Daha önce verilen yanıtlar sohbetlerde kalır.",
          "Your decision and contributions are linked to your account. Withdraw in Settings → General → Quick answers to remove your pending and published contributions from the pool. Earlier replies remain in chats.",
        )}
      </p>
      <p>
        <strong>{text("Kullanım limiti", "Usage limit")}</strong>{" "}
        {text(
          "Yeni yanıt üretilirken limitin daha hızlı, onaylı yanıtlar eşleştiğinde daha yavaş tükenebilir. İki seçenekte de aynı kural geçerli. Reddedersen katkı göndermeyiz.",
          "Your limit may run down faster when generating new answers and more slowly when approved answers match. The same rules apply either way. If you decline, we won’t submit contributions.",
        )}
      </p>
      {error ? (
        <div role="alert">
          {text(
            "Tercih doğrulanamadı. Güncel durumu kontrol et.",
            "Could not verify your choice. Check the current setting.",
          )}
          <button type="button" style={button} onClick={() => reload((n) => n + 1)}>
            {text("Tekrar dene", "Try again")}
          </button>
        </div>
      ) : !current ? (
        <p role="status">{text("Yükleniyor…", "Loading…")}</p>
      ) : first ? (
        <div style={actions}>
          <button type="button" style={button} disabled={busy} onClick={() => decide(false)}>
            {text("Reddet", "Decline")}
          </button>
          <button type="button" style={button} disabled={busy} onClick={() => decide(true)}>
            {text("İzin ver", "Allow")}
          </button>
        </div>
      ) : (
        <div style={actions}>
          <p role="status">
            {current.enabled
              ? text("Katkı izni açık", "Sharing on")
              : text("Katkı izni kapalı", "Sharing off")}
          </p>
          <button type="button" style={button} disabled={busy} onClick={() => decide(!current.enabled)}>
            {current.enabled
              ? text("İznimi geri çek", "Withdraw permission")
              : text("Katkı izni ver", "Allow contributions")}
          </button>
        </div>
      )}
      {first && (
        <button
          type="button"
          disabled={busy}
          onClick={() => setLater(true)}
          style={{ ...button, width: "100%", border: 0, fontWeight: 400, background: "transparent" }}
        >
          {text("Daha sonra karar ver", "Decide later")}
        </button>
      )}
    </section>
  );
  return first ? (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) setLater(true);
      }}
      aria-labelledby={title}
      style={{
        margin: "auto",
        borderRadius: 20,
        border: "1px solid var(--line, #666)",
        background: "var(--panel, #171a20)",
        color: "var(--text, white)",
        width: "min(500px, 94vw)",
        maxHeight: "90dvh",
        padding: "12px 22px",
        overflowY: "auto",
      }}
    >
      {content}
    </dialog>
  ) : (
    content
  );
}
