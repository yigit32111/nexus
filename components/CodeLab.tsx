"use client";
import {useInterfaceLanguage} from "./InterfaceLanguage";

import { useEffect, useRef, useState } from "react";
import { runMiniCode } from "../lib/workspace/intelligence";
import { CODE_LAB_MAX_SOURCE, runCodeLabJavaScript } from "../lib/workspace/code-lab";
import type {WorkIntent} from "../lib/workspace/work-intent";

const examples = {
  numeric: "a = 15\nb = 25\nprint(a + b)",
  javascript: "const sayılar = [15, 25];\nconsole.log(sayılar.reduce((toplam, sayı) => toplam + sayı, 0));",
};
const runErrors = {
  limit: "JavaScript çalışma sınırı aşıldı.",
  javascript: "JavaScript tamamlanamadı. Sözdizimini ve bellek kullanımını kontrol et.",
  unavailable: "JavaScript ortamı bu tarayıcıda başlatılamadı.",
  stopped: "Çalıştırma durduruldu.",
};

function downloadText(text: string, filename: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CodeLab({ active, exportText,initialRequest }: { active: boolean; exportText: (text: string) => void;initialRequest?:WorkIntent }) {
 const {t}=useInterfaceLanguage();
  const [language, setLanguage] = useState<keyof typeof examples>(initialRequest?.language??"numeric");
  const [drafts, setDrafts] = useState(()=>initialRequest?{numeric:initialRequest.language==="numeric"?initialRequest.code??"":"",javascript:initialRequest.language==="javascript"?initialRequest.code??"":" "}:examples);
  const [result, setResult] = useState<{ text: string; error: boolean; truncated?: boolean } | null>(null);
  const [running, setRunning] = useState(false);
  const currentRun = useRef<AbortController | null>(null);
  const [prompt, setPrompt] = useState(initialRequest?.code?"":initialRequest?.request??"");
  const currentDraft=useRef<AbortController|null>(null);
  const [drafting, setDrafting] = useState(false);
  const [draftStatus, setDraftStatus] = useState("");
  const code = drafts[language];
  const output = result && !result.error ? result.text : "";

  useEffect(() => () => { currentRun.current?.abort();currentDraft.current?.abort(); }, [active]);

  function updateCode(value: string) {
    setDrafts(previous => ({ ...previous, [language]: value }));
    setResult(null);
  }

  async function run() {
    if (!active || currentRun.current || currentDraft.current || !code.trim()) return;
    if (language === "numeric") {
      try {
        setResult({ text: runMiniCode(code), error: false });
      } catch (error) {
        setResult({ text: error instanceof Error ? error.message : "Geçersiz kod.", error: true });
      }
      return;
    }

    const controller = new AbortController();
    currentRun.current = controller;
    setRunning(true);
    setResult(null);
    const completed = await runCodeLabJavaScript(code, controller.signal);
    if(currentRun.current!==controller)return;
    currentRun.current = null;
    setRunning(false);
    setResult(completed.ok ? { text: completed.text, error: false, truncated: completed.truncated } :
      { text: runErrors[completed.reason], error: true });
  }

  async function draftCode() {
    if (!active || currentDraft.current || currentRun.current || prompt.trim().length < 3) return;
    const controller=new AbortController();currentDraft.current=controller;
    setDrafting(true);
    setDraftStatus("Kod taslağı hazırlanıyor…");
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.any([controller.signal,AbortSignal.timeout(40000)]),
        body: JSON.stringify({
          stream: false, model: "auto", comparison:true, preferences: { memoryMode: "off", historyRecall: false,webAccess:false,webSearch:false,skipResponseCache:true },
          messages: [{
            role: "user",
            content: (language === "javascript"
              ? "Code Lab için en fazla 4.000 karakterlik JavaScript yaz. Yalnızca kod döndür. Çıktı için console.log() kullan. DOM, paket, dosya ve ağ işlemleri kullanma. Görev: "
              : "Code Lab için en fazla 60 satırlık sayısal kod yaz. Yalnızca kod döndür. Sayılar, değişkenler, + - * / %, print() ve girintili for i in range(n): kullanabilirsin. Metin, import, dosya veya ağ işlemleri kullanma. Görev: ") + prompt.trim(),
          }],
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Taslak oluşturulamadı.");
      if(data.completionNotice)throw Error("Model yanıtı tamamlanmadı.");
      if(controller.signal.aborted)return;
      const candidate = typeof data.reply === "string"
        ? data.reply.trim().replace(/^\x60{3}(?:javascript|js|python|py|text)?\s*\n([\s\S]*?)\n\x60{3}$/i, "$1").trim() : "";
      if (!candidate || candidate.length > CODE_LAB_MAX_SOURCE) throw new Error("Model geçerli uzunlukta bir taslak döndürmedi.");
      updateCode(candidate);
      setDraftStatus("Taslak editöre eklendi. İnceledikten sonra Çalıştır’a bas.");
    } catch (error) {
      if(!controller.signal.aborted)setDraftStatus(error instanceof Error && !["TimeoutError", "TypeError"].includes(error.name)
        ? error.message : "Kod taslağı alınamadı. Tekrar deneyebilirsin.");
    } finally {
      if(currentDraft.current===controller){currentDraft.current=null;setDrafting(false);}
    }
  }

  return <section className="nx-tool-card nx-code-lab" hidden={!active}>
    <h2 className="nx-no-print">Code Lab</h2>
    {initialRequest?.language==="numeric"&&<p>{t("Sayısal kod ortamı tam Python değildir; yalnızca desteklenen sayısal sözdizimi çalışır.")}</p>}
    <p className="nx-no-print">{language === "javascript"
      ? t("JavaScript tarayıcıda ayrı bir ortamda çalışır. Çıktı için console.log() kullan.")
      : t("Tarayıcıda sayısal kod yaz. Değişkenler, print() ve range() döngüleri desteklenir.")}</p>
    <label className="nx-no-print" htmlFor="code-lab-language">{t("Çalıştırma ortamı")}</label>
    <select className="nx-no-print" id="code-lab-language" disabled={drafting || running} value={language} onChange={event => {
      setLanguage(event.target.value === "javascript" ? "javascript" : "numeric");
      setResult(null);
      setDraftStatus("");
    }}>
      <option value="numeric">{t("Sayısal kod")}</option>
      <option value="javascript">JavaScript</option>
    </select>
    <details className="nx-no-print" open={Boolean(initialRequest&&!initialRequest.code)||undefined}>
      <summary>{t("Yapay zekâya kod yazdır")}</summary>
      <form onSubmit={(event) => { event.preventDefault(); void draftCode(); }}>
        <label htmlFor="workspace-code-prompt">{t("Yazılacak kodu tarif et")}</label>
        <input id="workspace-code-prompt" value={prompt} maxLength={6000} disabled={drafting || running}
          onChange={(event) => setPrompt(event.target.value)} />
        <button type="submit" disabled={drafting || running || prompt.trim().length < 3}>{t("Kod taslağı yaz")}</button>
      </form>
      <p role="status">{t(draftStatus)}</p>{drafting&&<button type="button" onClick={()=>currentDraft.current?.abort()}>{t("Durdur")}</button>}
    </details>
    <div className="nx-code-grid nx-no-print">
      <div>
        <label htmlFor="workspace-code">{language === "javascript" ? t("JavaScript kodu") : t("Sayısal kod")}</label>
        <textarea id="workspace-code" spellCheck={false} autoCapitalize="off" autoComplete="off"
          value={code} onChange={(event) => updateCode(event.target.value)} maxLength={CODE_LAB_MAX_SOURCE} disabled={drafting || running}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && code.trim()) {
              event.preventDefault();
              void run();
            }
          }} />
        <div className="nx-tool-row">
          {running ? <button type="button" onClick={() => currentRun.current?.abort()}>{t("Durdur")}</button> :
            <button type="button" disabled={drafting || !code.trim()} onClick={() => void run()}>{t("Çalıştır")}</button>}
          <button type="button" disabled={drafting || running} onClick={() => updateCode(examples[language])}>{t("Örnek kod")}</button>
          <button type="button" disabled={!code.trim()} onClick={() => downloadText(code, language === "javascript" ? "nexus-kod.js" : "nexus-kod.txt")}>{t("Kodu indir")}</button>
        </div>
      </div>
      <div>
        <h3>{t("Kod çıktısı")}</h3>
        <pre aria-live="polite">{running ? t("Kod çalışıyor…") : result ? (result.error ? `${t("Hata:")} ${t(result.text)}` : result.text || t("(çıktı yok)")) : t("Kodu çalıştırınca çıktı burada görünür.")}</pre>
        {result?.truncated && <p role="status">{t("Çıktı sınırına ulaşıldı.")}</p>}
        <div className="nx-tool-row">
          <button type="button" disabled={!output} onClick={() => downloadText(output, "nexus-kod-ciktisi.txt")}>{t("Çıktıyı indir")}</button>
          <button type="button" disabled={!output} onClick={() => exportText(output)}>{t("Dosyaya aktar")}</button>
          <button type="button" disabled={!output} onClick={() => window.print()}>{t("Çıktıyı yazdır")}</button>
        </div>
      </div>
    </div>
    {active && output && <pre className="nx-print-only">{output}</pre>}
  </section>;
}
