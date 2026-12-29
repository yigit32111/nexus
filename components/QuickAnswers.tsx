"use client";
import { useState } from "react";
import { quickOptions } from "../lib/cache/preferences";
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
          ? "On this device, when enabled by NEXUS. Auto only, memory off, standard style. No contributions are collected."
          : "Bu cihazda, NEXUS etkinleştirdiğinde. Yalnızca Auto, kapalı hafıza ve standart yanıt tarzı. Katkı toplanmıyor."}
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
            onChange={() => {
              const next = { ...o, [k]: !o[k] };
              try {
                localStorage.setItem(
                  "quick-v1/" + account,
                  JSON.stringify(next),
                );
                set(next);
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
  const [, id, v, date, signature, details] = model.split("/");
  const [state, set] = useState("");
  const f = resolveFact(question);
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
    set("…");
    const res = await fetch("/api/cache", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "vote",
        vote,
        id,
        version: Number(v),
        signature,
      }),
    }).catch(() => null);
    set(
      res?.ok
        ? en
          ? "Received"
          : "Kaydedildi"
        : en
          ? "Already voted or unavailable"
          : "Oy kullanılmış veya kayıt kapalı",
    );
  }
  return (
    <details style={{ marginBlock: 12 }}>
      <summary style={{ cursor: "pointer", color: "var(--gold)" }}>
        ⚡ {en ? "Quick answer" : "Hızlı yanıt"}
      </summary>
      {details === "1" && (
        <p>
          {en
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
          !state &&
          ["helpful", "unhelpful", "wrong", "stale", "irrelevant"].map(
            (k, i) => (
              <button type="button" key={k} onClick={() => vote(k)}>
                {names[i]}
              </button>
            ),
          )}
        <span role="status">{state}</span>
        {regenerate && (
          <button type="button" onClick={regenerate}>
            {en ? "Generate with AI" : "Yapay zekâyla yeniden oluştur"}
          </button>
        )}
      </div>
    </details>
  );
}
