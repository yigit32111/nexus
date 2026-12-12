"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FileText, FileUp, Sparkles, Trash2, X } from "lucide-react";
import { Gem, GemDocMeta } from "../types/nexus";
import { bytesLabel, uid } from "../lib/nexus-utils";
import { renderGemIcon } from "./Sidebar";

type GemModalProps = {
  gem?: Gem;
  accountId: string;
  semanticEmbeddings: boolean;
  onSave: (gem: Gem) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
};

const ICONS: Gem["icon"][] = ["sparkles", "code", "search", "pen", "graduation"];

export function GemModal({ gem, accountId, semanticEmbeddings, onSave, onDelete, onClose }: GemModalProps) {
  const [gemId] = useState(() => gem?.id || uid());
  const [name, setName] = useState(gem?.name || "");
  const [description, setDescription] = useState(gem?.description || "");
  const [instruction, setInstruction] = useState(gem?.instruction || "");
  const [icon, setIcon] = useState<Gem["icon"]>(gem?.icon || "sparkles");
  const [documents, setDocuments] = useState<GemDocMeta[]>(gem?.documents || []);
  const [uploading, setUploading] = useState(false);
  const [docError, setDocError] = useState("");
  const [indexing, setIndexing] = useState(false);
  const [indexNotice, setIndexNotice] = useState("");
  const [indexController, setIndexController] = useState<AbortController | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const previous = document.activeElement;
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    nameRef.current?.focus({preventScroll:true});
    return () => {
      dialog.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({preventScroll:true});
    };
  }, []);
  const docInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => indexController?.abort(), [indexController]);

  async function runIndex() {
    if (!accountId || !semanticEmbeddings || indexing || uploading || !documents.length) return;
    if (!window.confirm("Bir belge parçası için ücretsiz anlamsal indeksleme başlatılsın mı? Belge parçaları embedding sağlayıcısına gönderilebilir.")) return;
    const controller = new AbortController();
    setIndexController(controller);
    setIndexing(true);
    setIndexNotice("");
    try {
      const res = await fetch("/api/gems/index", {method:"POST", headers:{"Content-Type":"application/json","X-Nexus-Knowledge-Account":accountId}, body:JSON.stringify({gemId}), signal:controller.signal});
      const data = await res.json();
      if (!res.ok) {
        setIndexNotice(data.error === "consent_required" ? "Anlamsal arama iznini ayarlardan kaydet." : data.error === "disabled" ? "Kalıcı indeksleme henüz etkin değil." : "İndeksleme doğrulanamadı. Otomatik tekrar yapılmadı.");
      } else if (data.status === "completed") setIndexNotice("Bir belge parçasının indeksi doğrulandı. Diğer bekleyen parçalar için işlemi yeniden seçebilirsin.");
      else if (data.status === "empty") setIndexNotice("Bekleyen indeks işi yok. Engellenmiş işler otomatik yeniden çalıştırılmaz.");
      else if (data.status === "blocked") setIndexNotice("Bu indeks işi engellendi. Otomatik tekrar yapılmadı.");
      else setIndexNotice("İndeksleme sonucu doğrulanamadı. Otomatik tekrar yapılmadı.");
    } catch { if (!controller.signal.aborted) setIndexNotice("İndeksleme doğrulanamadı. Otomatik tekrar yapılmadı."); }
    finally { if (!controller.signal.aborted) {setIndexing(false);setIndexController(null);} }
  }

  async function handleDocUpload(list: FileList | null) {
    if (!list?.length || indexing) return;
    setUploading(true);
    setDocError("");

    try {
      for (const file of Array.from(list).slice(0, 4)) {
        if (!accountId) throw new Error("Oturum doğrulanamadı.");
        if (file.size > 8 * 1024 * 1024) throw new Error("Dosya boyutu en fazla 8 MB olabilir.");
        const type = /\.(md|txt)$/i.test(file.name) ? "text/plain" : file.type;
        if (type !== "text/plain" && type !== "application/pdf") throw new Error("PDF, TXT veya Markdown dosyası seç.");
        const res = await fetch("/api/gems/docs", {
          method: "POST",
          headers: {
            "Content-Type": type,
            "X-Nexus-Knowledge-Account": accountId,
            "X-Nexus-Gem": gemId,
            "X-Nexus-Filename": encodeURIComponent(file.name),
          },
          body: file,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Doküman yüklenemedi.");
        setDocuments((prev) => [
          ...prev,
          { id: data.id, name: data.name, size: data.size, chunkCount: data.chunkCount },
        ]);
      }
    } catch (err: any) {
      setDocError(err?.message || "Dosya eklenemedi.");
    } finally {
      setUploading(false);
      if (docInputRef.current) docInputRef.current.value = "";
    }
  }

  async function handleRemoveDoc(docId: string) {
    if (!accountId || uploading || indexing) return;
    setUploading(true);
    setDocError("");
    try {
      const response = await fetch(`/api/gems/docs?docId=${encodeURIComponent(docId)}`, {
        method: "DELETE", headers: {"X-Nexus-Knowledge-Account": accountId},
      });
      if (!response.ok) throw new Error();
      setDocuments(prev => prev.filter(d => d.id !== docId));
    } catch {
      setDocError("Belge silinemedi. Bağlantını kontrol edip tekrar dene.");
    } finally {
      setUploading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (uploading || indexing || !name.trim() || !instruction.trim()) return;
    onSave({
      id: gemId,
      name: name.trim().slice(0, 48),
      description: description.trim().slice(0, 120) || "Özel NEXUS asistanı",
      instruction: instruction.trim().slice(0, 2000),
      icon,
      documents,
    });
    onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="gem-heading"
      className="modal-backdrop gem-backdrop"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className="gem-dialog">
        <header className="settings-header">
          <div>
            <div className="settings-eyebrow">NEXUS GEMS · BİLGİ BANKASI</div>
            <h2 id="gem-heading">{gem ? "Gem'i Düzenle" : "Yeni Gem Oluştur"}</h2>
            <p>Özel sistem talimatı ve kalıcı referans dosyaları (RAG) tanımla.</p>
          </div>
          <button type="button" className="icon-button" aria-label="Gem penceresini kapat" onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="gem-form">
          <label className="setting-label" htmlFor="gem-name">İkon ve Ad</label>
          <div className="gem-name-row">
            <div className="gem-icon-picker">
              {ICONS.map((ic) => (
                <button
                  key={ic}
                  aria-label={{sparkles:"Parıltı",code:"Kod",search:"Arama",pen:"Kalem",graduation:"Eğitim"}[ic]}
                  aria-pressed={icon===ic}
                  type="button"
                  className={icon === ic ? "active" : ""}
                  onClick={() => setIcon(ic)}
                >
                  {renderGemIcon(ic, 15)}
                </button>
              ))}
            </div>
            <input
              id="gem-name"
              ref={nameRef}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Örn: Hukuk Danışmanı, Proje Mimarı…"
              required
            />
          </div>

          <label className="setting-label" htmlFor="gem-description">Kısa Açıklama</label>
          <input
            id="gem-description"
            className="gem-input"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Bu asistan ne yapar?"
          />

          <label className="setting-label" htmlFor="gem-instruction">Sistem Talimatları (Persona)</label>
          <textarea
            id="gem-instruction"
            className="memory-textarea"
            rows={4}
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder="Asistanın rolünü, yanıt formatını ve kurallarını yaz…"
            required
          />

          {/* Knowledge Base RAG Files */}
          <div className="setting-label">Bilgi Bankası Dosyaları (PDF / TXT / MD)</div>
          <div className="gem-kb-box">
            <input
              ref={docInputRef}
              type="file"
              multiple
              accept=".pdf,.txt,.md"
              hidden
              onChange={(e) => void handleDocUpload(e.target.files)}
            />
            <button
              type="button"
              className="gem-kb-upload-btn"
              onClick={() => docInputRef.current?.click()}
              disabled={uploading || indexing}
            >
              <FileUp size={15} />
              <span>{uploading ? "Parçalanıp indeksleniyor…" : "Referans Dosya Ekle"}</span>
            </button>

            {docError && <p role="alert" className="inline-warning" style={{ margin: "6px 0 0" }}>{docError}</p>}

            {documents.length > 0 && (
              <div className="gem-kb-list">
                {documents.map((d) => (
                  <div key={d.id} className="gem-kb-item">
                    <FileText size={13} />
                    <span>{d.name}</span>
                    <small>
                      {bytesLabel(d.size)} · {d.chunkCount} parça
                    </small>
                    <button
                      type="button"
                      disabled={indexing || uploading}
                      onClick={() => void handleRemoveDoc(d.id)}
                      title="Dosyayı kaldır"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {documents.length > 0 && <div>
            <button type="button" className="gem-kb-upload-btn" disabled={!semanticEmbeddings || indexing || uploading || !accountId} onClick={() => void runIndex()}>{indexing ? "İndeks doğrulanıyor…" : "Bir belge parçasını kalıcı olarak indeksle"}</button>
            {!semanticEmbeddings && <small>Önce ayarlardan GEM anlamsal arama iznini aç.</small>}
            {indexNotice && <p role="status">{indexNotice}</p>}
          </div>}
          <p className="settings-model-summary">Sohbet modeli üst menüden seçilir.</p>

          <footer className="gem-form-footer">
            {gem && !gem.builtIn && onDelete ? (
              <button
                type="button"
                className="clear-memory-button"
                style={{ marginTop: 0 }}
                onClick={() => {
                  onDelete(gem.id);
                  onClose();
                }}
              >
                <Trash2 size={14} /> Gem'i Sil
              </button>
            ) : (
              <span />
            )}

            <button type="submit" className="done-button">
              <Sparkles size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
              Kaydet
            </button>
          </footer>
        </form>
      </section>
    </dialog>
  );
}
