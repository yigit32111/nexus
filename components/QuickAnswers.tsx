"use client";
import { useEffect, useState } from "react";
import { preferenceKey, quickOptions, updateQuickOption } from "../lib/cache/preferences";
import { resolveFact } from "../lib/cache/catalog";
export function QuickSettings({
  account,
  en,
}: {
  account: string;
  en: boolean;
}) {
  const [o, set] = useState(() => quickOptions(account));
  const [failed, error] = useState(false);
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key !== null && event.key !== preferenceKey(account)) return;
      set(quickOptions(account));
      error(false);
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [account]);
  const labels = {
    verified: en
      ? "Use verified public answers"
      : "Doğrulanmış genel cevapları kullan",
    semantic: en ? "Allow semantic matching" : "Anlamsal eşleşmeye izin ver",
    fresh: en
      ? "Always generate fresh answers"
      : "Her zaman yeni cevap oluştur",
    details: en ? "Show cache details" : "Önbellek ayrıntılarını göster",
    contribute: en ? "Allow future contributions" : "Gelecekte katkı izni ver",
  };
  return (
    <fieldset
      style={{ border: "1px solid #c6a45b60", borderRadius: 16, padding: 16 }}
    >
      <legend>⚡ {en ? "Quick answers" : "Hızlı yanıtlar"}</legend>
      <p>
        {en
          ? "Verified public answers require Auto, memory off and standard settings. Published exact replies can appear on any NEXUS model. Always generate fresh answers skips both."
          : "Doğrulanmış genel cevaplar için Auto, kapalı hafıza ve standart ayarlar gerekir. Tam eşleşen hazır yanıtlar tüm Nexus modellerinde gösterilebilir. “Her zaman yeni cevap oluştur” ikisini de atlar."}
      </p>
      {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
        <label
          key={k}
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
            minHeight: 44,
          }}
        >
          <input
            type="checkbox"
            checked={o[k]}
            disabled={k === "semantic" && !o.verified}
            onChange={(event) => {
              try {
                const next = updateQuickOption(quickOptions(account), k, event.target.checked);
                localStorage.setItem(preferenceKey(account), JSON.stringify(next));
                set(next);
                error(false);
              } catch {
                error(true);
              }
            }}
          />
          {labels[k]}
        </label>
      ))}
      {failed && (
        <p role="alert">
          {en ? "Storage unavailable" : "Tercih kaydedilemedi"}
        </p>
      )}
    </fieldset>
  );
}
export function QuickBadge({
  model,
  en,
  question,
  regenerate,
}: {
  model: string;
  en: boolean;
  question: string;
  regenerate?: () => void;
}) {
  const [, id, v, date, signature, details, origin] = model.split("/");
  const [state, set] = useState<"idle" | "sending" | "received" | "closed" | "retry">("idle");
  const status = {
    idle: "",
    sending: en ? "Sending…" : "Gönderiliyor…",
    received: en ? "Received" : "Kaydedildi",
    closed: en ? "Already voted or unavailable" : "Oy kullanılmış veya kayıt kapalı",
    retry: en ? "Could not send. Try again." : "Gönderilemedi. Tekrar deneyebilirsin.",
  };
  const f = origin === "manual" ? undefined : resolveFact(question);
  const names = en
    ? ["Helpful", "Not helpful", "Incorrect", "Outdated", "Irrelevant"]
    : [
        "Faydalı",
        "Faydalı değil",
        "Yanlış bilgi",
        "Güncel değil",
        "Soruma uygun değil",
      ];
  async function vote(vote: string) {
    if (state !== "idle" && state !== "retry") return;
    set("sending");
    const res = await fetch("/api/cache", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "vote",
        vote,
        id,
        version: Number(v),
        signature,
      }),
    }).catch(() => null);
    if (res?.ok) set("received");
    else if (!res || res.status >= 500 || res.status === 429 || res.status === 408) set("retry");
    else set("closed");
  }
  const manual = origin === "manual";
  if (manual && details !== "1" && signature === "off" && !regenerate) return null;
  return (
    <details style={{ marginBlock: 12 }}>
      <summary style={{ cursor: "pointer", color: manual ? "var(--muted)" : "var(--gold)" }}>
        {manual ? (en ? "Response details" : "Yanıt ayrıntıları") : (en ? "⚡ Quick answer" : "⚡ Hızlı yanıt")}
      </summary>
      {details === "1" && (
        <p>
          {manual
            ? (en ? "Saved reply · No model call · 0 credits" : "Kayıtlı yanıt · Model çağrısı yok · 0 kredi")
            : en
            ? "Verified NEXUS knowledge · Cached · No model call · 0 credits"
            : "Doğrulanmış NEXUS bilgi havuzu · Önbellek · Model çağrısı yok · 0 kredi"}{" "}
          · {new Date(Number(date)).toLocaleDateString(en ? "en" : "tr")}{" "}
          {f && (
            <a href={f.source} target="_blank" rel="noreferrer">
              {en ? "Source" : "Kaynak"}
            </a>
          )}
        </p>
      )}
      <div className="refine-pills">
        {signature !== "off" &&
          (state === "idle" || state === "retry" || state === "sending") &&
          ["helpful", "unhelpful", "wrong", "stale", "irrelevant"].map(
            (k, i) => (
              <button type="button" key={k} disabled={state === "sending"} onClick={() => vote(k)}>
                {names[i]}
              </button>
            ),
          )}
        <span role="status">{status[state]}</span>
        {regenerate && (
          <button type="button" onClick={regenerate}>
            {en ? "Generate with AI" : "Yapay zekâyla yeniden oluştur"}
          </button>
        )}
      </div>
    </details>
  );
}
