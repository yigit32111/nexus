"use client";
import ContributionConsent from "./ContributionConsent";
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
    details: en ? "Show dictionary sources" : "Sözlük kaynaklarını göster",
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
            disabled={(k === "semantic" || k === "details") && !o.verified}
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
      <ContributionConsent account={account} en={en}/>
    </fieldset>
  );
}
export function AnswerExtras({
  model,
  en,
  question,
  feedback,
}: {
  model: string;
  en: boolean;
  question: string;
  feedback?: "up" | "down";
}) {
  const [, id, v, , signature, details, origin] = model.split("/");
  const [state, set] = useState<"idle" | "sending" | "received" | "closed" | "retry">("idle");
  const status = {
    idle: "",
    sending: en ? "Sending…" : "Gönderiliyor…",
    received: en ? "Received" : "Kaydedildi",
    closed: en ? "Feedback already sent or unavailable" : "Geri bildirim gönderilmiş veya şu an alınamıyor",
    retry: en ? "Could not send. Try again." : "Gönderilemedi. Tekrar deneyebilirsin.",
  };
  const source = origin !== "manual" && details === "1" ? resolveFact(question)?.source : undefined;
  const canVote = !!feedback && !!signature && signature !== "off";
  if (!source && !canVote) return null;
  const choices = feedback === "up"
    ? { helpful: en ? "Helpful" : "Faydalı" }
    : {
        unhelpful: en ? "Not helpful" : "Faydalı değil",
        wrong: en ? "Incorrect" : "Yanlış bilgi",
        stale: en ? "Outdated" : "Güncel değil",
        irrelevant: en ? "Irrelevant" : "Soruma uygun değil",
      };
  async function vote(vote: string) {
    if (state !== "idle" && state !== "retry") return;
    set("sending");
    const res = await fetch("/api/cache", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: origin==="community" ? "contributionVote" : "vote",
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
  return (
    <>
      {source && (
        <a href={source} target="_blank" rel="noreferrer">
          {en ? "Source" : "Kaynak"}
        </a>
      )}
      {canVote && (
        <div className="refine-pills">
          {(state === "idle" || state === "retry" || state === "sending") && (
            <>
              <span>{en ? "Send feedback" : "Geri bildirim gönder"}</span>
              {Object.entries(choices).map(([key, label]) => (
                <button type="button" key={key} disabled={state === "sending"} onClick={() => vote(key)}>
                  {label}
                </button>
              ))}
            </>
          )}
          <span role="status">{status[state]}</span>
        </div>
      )}
    </>
  );
}
