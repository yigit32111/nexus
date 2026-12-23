"use client";
import {useInterfaceLanguage} from "./InterfaceLanguage";

import { useMemo, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  History,
  Share2,
  Sparkles,
  X,
} from "lucide-react";
import { CanvasDoc } from "../types/nexus";
import { uid } from "../lib/nexus-utils";
import {canvasDownloadName} from "../lib/workspace/canvas-download";
import {CanvasCloudControls} from "./CanvasCloudControls";
import {canvasHasUnsavedChanges,saveCanvasVersion,switchCanvasVersion} from "../lib/workspace/canvas-versions";
import {buildStaticCanvasPreview,canvasPreviewKind,interactiveCanvasApproved,canvasShareUrl,MAX_STATIC_PREVIEW_CHARS,MAX_INTERACTIVE_PREVIEW_CHARS,type CanvasPreviewSource} from "../lib/workspace/canvas-preview";

type CanvasPanelProps = {
  cloudAccountId?:string;
  tabSaveFailed:boolean;
  doc: CanvasDoc;
  onChange: (updated: CanvasDoc) => boolean;
  onClose: () => void;
  onAskNexusRefine: (instruction: string) => void;
  onNotify: (msg: string) => void;
};

function buildReactPreview(content: string): string {
  // Clean ES module imports so Babel Standalone UMD runs smoothly
  const cleanedCode = content
    .replace(/import\s+[\s\S]*?from\s+['"][^'"]+['"];?\n?/g, "")
    .replace(/export\s+default\s+function\s+([A-Za-z0-9_]+)/g, "function $1")
    .replace(/export\s+default\s+/g, "const __DefaultExport = ")
    .replace(/<\/script>/gi, "<\\/script>");

  const componentMatch = cleanedCode.match(/function\s+([A-Z][A-Za-z0-9_]*)\s*\(/);
  const rootComponent = componentMatch ? componentMatch[1] : "__DefaultExport";

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <script src="https://cdn.tailwindcss.com"></script>
  <script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"></script>
  <script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>
  <script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
  <style>body { margin: 0; font-family: system-ui, sans-serif; background: #ffffff; color: #111827; }</style>
</head>
<body>
  <div id="root"></div>
  <script type="text/babel">
    const { useState, useEffect, useMemo, useRef, useCallback } = React;
    ${cleanedCode}
    const root = ReactDOM.createRoot(document.getElementById('root'));
    if (typeof ${rootComponent} !== 'undefined') {
      root.render(React.createElement(${rootComponent}));
    } else {
      root.render(<div className="p-6 text-sm text-red-600">Bileşen render edilemedi.</div>);
    }
  </script>
</body>
</html>`;
}

export function CanvasPanel({
  doc,
  onChange,
  onClose,
  onAskNexusRefine,
  onNotify,
  cloudAccountId,
  tabSaveFailed,
}: CanvasPanelProps) {
  const {t,language}=useInterfaceLanguage();
  const previewKind = canvasPreviewKind(doc.language, doc.content);

  const [tab, setTab] = useState<"edit" | "preview">("edit");
  const [approvedPreview,setApprovedPreview]=useState<CanvasPreviewSource|null>(null);
  const previewTooLarge=doc.content.length>(previewKind==="react"?MAX_INTERACTIVE_PREVIEW_CHARS:MAX_STATIC_PREVIEW_CHARS);
  const interactiveApproved=interactiveCanvasApproved(approvedPreview,doc);
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);

  const versions = doc.versions ?? [];
  const activeIdx =
    typeof doc.activeVersionIndex === "number" ? doc.activeVersionIndex : versions.length - 1;

  const sandboxHtml = useMemo(() => {
    if(tab!=="preview"||!previewKind||previewTooLarge)return null;
    return previewKind==="static"?buildStaticCanvasPreview(doc.content):interactiveApproved?buildReactPreview(doc.content):null;
  },[tab,previewKind,doc.content,previewTooLarge,interactiveApproved]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(doc.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify("İçerik kopyalanamadı. Tarayıcı izinlerini kontrol et.");
    }
  }

  function retryTabSave() {
    if(onChange(doc))onNotify(language==="en"?"Draft saved in this tab.":"Taslak bu sekmede kaydedildi.");
  }
  function handleSaveVersion() {
    const result=saveCanvasVersion(doc,uid());
    if(result.status==="unchanged"&&tabSaveFailed){retryTabSave();return;}
    if(result.status==="unchanged"){onNotify("Kaydedilecek yeni değişiklik yok.");return;}
    if(result.status==="limit"){onNotify("Canvas sürüm sınırına ulaşıldı. Çalışmanı dosya olarak indirebilirsin.");return;}
    if(result.status==="saved"&&onChange(result.doc))onNotify(`Canvas sürümü bu sekmede kaydedildi (${result.version.label}).`);
  }

  async function handleShare() {
    if (sharing) return;
    if(doc.content.length>100000){onNotify("Paylaşım sınırı 100.000 karakter. İçeriğin tamamını korumak için dosyayı indir.");return;}
    if (!window.confirm("Canvas içeriği bağlantıyı bilen herkes tarafından görüntülenebilir. Herkese açık paylaşım oluşturulsun mu?")) return;
    setSharing(true);
    try {
      const res = await fetch("/api/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shareType: "canvas",
          title: doc.title,
          language: doc.language,
          content: doc.content,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Paylaşım oluşturulamadı.");
      const url=canvasShareUrl(data,window.location.origin);
      if(!url){onNotify("Paylaşım yanıtındaki bağlantı doğrulanamadı.");return;}
      // Publishing a snapshot never overwrites current local edits.
      try {
        await navigator.clipboard.writeText(url);
        onNotify(`Herkese açık bağlantı kopyalandı: ${url}`);
      } catch {
        onNotify(`Paylaşım oluşturuldu; bağlantı kopyalanamadı: ${url}`);
      }
    } catch (err: any) {
      onNotify(err?.message || "Paylaşım linki oluşturulamadı.");
    } finally {
      setSharing(false);
    }
  }

  function handleDownload() {
    let url:string|undefined;
    try {
      const filename=canvasDownloadName(doc.title,doc.language);
      url=URL.createObjectURL(new Blob([doc.content],{type:"text/plain;charset=utf-8"}));
      const a=document.createElement("a");
      a.href=url;a.download=filename;
      document.body.appendChild(a);
      try{a.click();}finally{a.remove();}
    } catch {
      onNotify("Dosya indirilemedi.");
    } finally {
      // Mobile browsers may consume the object URL after the click returns.
      if(url){const objectUrl=url;window.setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);}
    }
  }

  return (
    <aside className="canvas-panel">
      <header className="canvas-header">
        <div className="canvas-title-group">
          <Code2 size={16} />
          <input
            className="canvas-title-input"
            value={doc.title}
            aria-label={t("Canvas dosya adı")}
            maxLength={512}
            onChange={(e) => onChange({ ...doc, title: e.target.value })}
          />
          <span className="canvas-lang-badge">{doc.language || t("metin")}</span>
        </div>

        <div className="canvas-actions">
          {previewKind && (
            <div className="canvas-tabs">
              <button
                type="button"
                className={tab === "edit" ? "active" : ""}
                aria-pressed={tab==="edit"}
                onClick={() => {setApprovedPreview(null);setTab("edit");}}
              >
                {t("Kod")}
              </button>
              <button
                type="button"
                className={tab === "preview" ? "active" : ""}
                aria-pressed={tab==="preview"}
                onClick={() => {setApprovedPreview(null);setTab("preview");}}
              >
                <Eye size={13} /> {previewKind === "static" ? t("Önizleme") : t("Canlı")}
              </button>
            </div>
          )}

          <button
            type="button"
            className="icon-button"
            onClick={handleSaveVersion}
            title={t("Yeni sürüm kaydet")}
          >
            <History size={15} />
          </button>

          <button
            type="button"
            className="icon-button"
            onClick={handleShare}
            disabled={sharing}
            title={t("Herkese açık link oluştur ve kopyala")}
          >
            <Share2 size={15} />
          </button>

          <button type="button" className="icon-button" onClick={handleCopy} title={t("Kopyala")}>
            {copied ? <Check size={15} /> : <Copy size={15} />}
          </button>

          <button type="button" className="icon-button" onClick={handleDownload} title={t("İndir")}>
            <Download size={15} />
          </button>

          <button type="button" className="icon-button" onClick={onClose} title={t("Canvas'ı kapat")}>
            <X size={16} />
          </button>
        </div>
      </header>

      {tabSaveFailed&&<div className="canvas-version-bar" role="alert">
        <span>{language==="en"?"Draft not saved in this tab. Download the file before reloading.":"Taslak bu sekmede kaydedilemedi. Yenilemeden önce dosyayı indir."}</span>
        <button type="button" onClick={retryTabSave}>{language==="en"?"Retry save":"Kaydı tekrar dene"}</button>
      </div>}
      {cloudAccountId&&<CanvasCloudControls key={cloudAccountId} accountId={cloudAccountId} doc={doc} onLoad={onChange} onNotify={onNotify}/>}
      {/* Version switcher bar */}
      {versions.length > 1 && (
        <div className="canvas-version-bar">
          <span>{t("Sürümler:")}</span>
          {versions.map((v, idx) => (
            <button
              key={v.id}
              type="button"
              className={idx === activeIdx ? "active" : ""}
              aria-pressed={idx===activeIdx}
              onClick={() => {
                if(idx===activeIdx)return;
                const dirty=canvasHasUnsavedChanges(doc);
                if(dirty&&!window.confirm(t("Kaydedilmemiş düzenlemeler var. Bu değişiklikleri bırakıp başka sürüme geçilsin mi?")))return;
                onChange(switchCanvasVersion(doc,idx,dirty));
              }}
            >
              {v.label}
            </button>
          ))}
        </div>
      )}

      <div className="canvas-body">
        {tab === "preview" && previewKind ? (
          previewTooLarge?<p role="status">{t("Önizleme için en fazla 100.000 karakter kullanılabilir.")}</p>:previewKind==="react"&&!interactiveApproved?<div className="canvas-preview-consent"><p>{t("Canlı önizleme kod çalıştırır ve harici kitaplıkları yükler. Yalnızca güvendiğin kodu çalıştır; hassas bilgileri önizlemeye ekleme.")}</p><button type="button" onClick={()=>setApprovedPreview({language:doc.language,content:doc.content})}>{t("Bu kodu çalıştır")}</button></div>:sandboxHtml===null?<p role="status">{t("Önizleme oluşturulamadı.")}</p>:<iframe
            className="canvas-preview-frame"
            sandbox={previewKind === "static" ? "" : "allow-scripts"}
            referrerPolicy="no-referrer"
            srcDoc={sandboxHtml}
            title={t("Canvas önizlemesi")}
          />
        ) : (
          <textarea
            className="canvas-editor"
            value={doc.content}
            onChange={(e) => onChange({ ...doc, content: e.target.value })}
            spellCheck={false}
            aria-label={t("Canvas düzenleyici")}
          />
        )}
      </div>

      <footer className="canvas-footer">
        <button
          type="button"
          className="canvas-ai-btn"
          onClick={() =>
            onAskNexusRefine(
              `Canvas üzerindeki şu içeriği incele, varsa hatalarını düzelt ve daha modern/temiz hale getir:\n\n\`\`\`${doc.language}\n${doc.content}\n\`\`\``
            )
          }
        >
          <Sparkles size={14} /> {t("NEXUS ile İyileştir")}
        </button>
        <span>{canvasHasUnsavedChanges(doc)?t("Kaydedilmemiş değişiklik · "):""}{doc.content.length} {t("karakter · Sekme içi sürümler")}</span>
      </footer>
    </aside>
  );
}
