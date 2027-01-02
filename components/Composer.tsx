"use client";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import type { WorkspaceArea } from "../lib/workspace/student-workspace";


import { RefObject } from "react";
import {
  Brain,
  FileText,
  Image as ImageIcon,
  LockKeyhole,
  Mic,
  Paperclip,
  Pencil,
  Radio,
  Send,
  Wand2,
  X,
} from "lucide-react";
import { UploadAttachment } from "../types/nexus";
import { bytesLabel } from "../lib/nexus-utils";
import {imageCreationPrompt} from "../lib/chat/tool-intent";

type ComposerProps = {
  input: string;
  draftFailed:boolean;
  missingFiles:boolean;
  onDismissMissingFiles:()=>void;
  area?: WorkspaceArea;
  onInputChange: (val: string) => void;
  onSubmit: () => void;
  imageEnabled?: boolean;
  imageReservation?: string;
  onStop: () => void;
  busy: boolean;
  notice: string;
  onClearNotice: () => void;
  editingMessageId: string | null;
  onCancelEdit: () => void;
  files: UploadAttachment[];
  onRemoveFile: (index: number) => void;
  onFilesSelected: (list: FileList | null) => void;
  fileRef: RefObject<HTMLInputElement | null>;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  isRecording: boolean;
  onToggleDictate: () => void;
  deepThinking: boolean;
  onToggleDeepThinking: () => void;
  onOpenLiveVoice: () => void;
  onEnhancePrompt: () => void;
  modelLabel: string;
  extraCredit?: {checked:boolean;onChange:(checked:boolean)=>void};
};

export function Composer({
  input,
  area="work",
  draftFailed, missingFiles, onDismissMissingFiles,
  onInputChange,
  onSubmit,
  imageEnabled=false,
  imageReservation="$0.25",
  onStop,
  busy,
  notice,
  onClearNotice,
  editingMessageId,
  onCancelEdit,
  files,
  onRemoveFile,
  onFilesSelected,
  fileRef,
  textareaRef,
  isRecording,
  onToggleDictate,
  deepThinking,
  onToggleDeepThinking,
  onOpenLiveVoice,
  onEnhancePrompt,
  modelLabel,
  extraCredit,
}: ComposerProps) {
 const {t,language}=useInterfaceLanguage();
  function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    if(area!=="work")return;
    const items = e.clipboardData?.items;
    if (!items) return;
    const pastedFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].kind === "file") {
        const f = items[i].getAsFile();
        if (f) pastedFiles.push(f);
      }
    }
    if (pastedFiles.length > 0) {
      e.preventDefault();
      const dt = new DataTransfer();
      pastedFiles.forEach((f) => dt.items.add(f));
      onFilesSelected(dt.files);
    }
  }

  return (
    <div className="composer-zone">
      {notice && (
        <div className="notice-bar" role="status">
          <span>{t(notice)}</span>
          <button type="button" aria-label={t("Bildirimi kapat")} onClick={onClearNotice}>
            <X size={14} />
          </button>
        </div>
      )}

      {missingFiles&&<div className="draft-file-alert" role="status">
        <span>{t("Dosyalar taslakta saklanmaz. Göndermeden önce tekrar ekle.")}</span>
        <button type="button" onClick={onDismissMissingFiles}>{t("Dosyasız devam et")}</button>
      </div>}
      {draftFailed&&<div className="draft-file-alert" role="status">
        {t("Bazı taslaklar sekmeye kaydedilemedi. Yenilemeden önce metni kopyala.")}
      </div>}
      {editingMessageId && (
        <div className="edit-indicator">
          <Pencil size={13} /> {t("Önceki mesaj düzenleniyor")}
          <button type="button" aria-label={t("Düzenlemeyi iptal et")} onClick={onCancelEdit}>
            <X size={13} />
          </button>
        </div>
      )}

      {files.length > 0 && (
        <div className="attachment-tray">
          {files.map((f, i) => (
            <div className="attachment-chip" key={`${f.name}-${i}`}>
              {f.type.startsWith("image/") ? <ImageIcon size={14} /> : <FileText size={14} />}
              <span>
                {f.name}
                <small>{bytesLabel(f.size)}</small>
              </span>
              <button type="button" aria-label={f.name + t(" dosyasını kaldır")} onClick={() => onRemoveFile(i)}>
                <X size={13} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="composer-box">
        {extraCredit && (
          <label className="composer-extra-credit">
            <input type="checkbox" checked={extraCredit.checked} disabled={busy} onChange={e=>extraCredit.onChange(e.target.checked)} />
            <span>{t("Aylık hakkım yetmezse satın aldığım ek krediyi kullan")}</span>
          </label>
        )}
        {area==="work"&&!busy&&!files.length&&!editingMessageId&&imageCreationPrompt(input)&&<div className="edit-indicator" role="status"><ImageIcon size={15}/> {imageEnabled?<>{t("Görsel oluşturulacak · Uygunsa hesabına özel sohbet geçmişine kaydedilir ·")} {imageReservation?`${imageReservation} bütçe rezervi`:t("OpenRouter kredisi kullanılır")}</>:t("Bu hesapta görsel oluşturma erişimi etkin değil.")}</div>}
        {input.trim()&&!editingMessageId&&!busy&&<div className="composer-draft-row">
          <span><Pencil size={12} aria-hidden="true"/>{draftFailed?t("Taslak"):t("Taslak · Bu sekme")}</span>
          <button type="button" onClick={()=>{
            if(window.confirm(t("Yazdığın taslak metni silinsin mi?"))){
              onInputChange("");textareaRef.current?.focus();
            }
          }}>{t("Metni temizle")}</button>
        </div>}
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
          onPaste={handlePaste}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onSubmit();
            }
          }}
          aria-label={t("NEXUS mesaj alanı")}
          placeholder={area==="chat"?(language==="en"?"Write a message…":"Mesaj yaz…"):(language==="en"?"Research, compare or create…":"Araştır, farklı modellere sor veya oluştur…")}
          rows={1}
          disabled={busy}
        />

        <div className="composer-controls">
          <div className="composer-tools">
            <input
              ref={fileRef}
              type="file"
              multiple
              accept=".pdf,.txt,.csv,.docx,.xlsx,.pptx,text/csv,image/png,image/jpeg,image/webp,.heic,.heif,image/heic,image/heif,.mp4,.webm,video/mp4,video/webm"
              hidden
              onChange={(e) => onFilesSelected(e.target.files)}
            />
            {area==="work"&&<button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label={t("Dosya ekle (belge, görsel, MP4/WebM — 4 kare, ses yok)")}
              title={t("Dosya ekle (belge, görsel, MP4/WebM — 4 kare, ses yok)")}
            >
              <Paperclip size={17} />
            </button>}

            <button
              type="button"
              onClick={onToggleDictate}
              className={isRecording ? "recording" : ""}
              aria-label={isRecording ? t("Kaydı durdur") : t("Sesle yaz")}
              title={isRecording ? t("Kaydı durdur") : t("Sesle yaz")}
            >
              <Mic size={17} />
            </button>

            {area==="chat"&&<button
              type="button"
              onClick={onOpenLiveVoice}
              aria-label={t("NEXUS Live — Tam ekran eller serbest sesli sohbet")}
              title={t("NEXUS Live — Tam ekran eller serbest sesli sohbet")}
            >
              <Radio size={17} />
            </button>}

            {area==="work"&&<div className="composer-modes">
              <button type="button" className="composer-tool-toggle" title={t("Derin düşünme")} aria-pressed={deepThinking}
                disabled={busy} onClick={onToggleDeepThinking}>
                <Brain size={15} aria-hidden="true" /> {t("Derin düşünme")}
              </button>
            </div>}


            {area==="work" && input.trim().length >= 6 && !busy && (
              <button
                type="button"
                className="composer-tool-toggle"
                onClick={onEnhancePrompt}
                title={t("İstemi daha detaylı ve etkili hale getir")}
              >
                <Wand2 size={14} />
                <span>{t("Geliştir")}</span>
              </button>
            )}

            <span className="composer-model">{modelLabel || t("Varsayılan model")}</span>
          </div>

          <div className="composer-send">
            <span>{t("Enter ile gönder · Shift+Enter yeni satır")}</span>
            {busy ? (
              <button
                type="button"
                onClick={onStop}
                aria-label={t("Durdur")}
              title={t("Durdur")}
                className="stop-button"
              >
                <X size={17} />
              </button>
            ) : (
              <button
                type="button"
                onClick={onSubmit}
                disabled={missingFiles||(!input.trim() && !files.length)}
                aria-label={t("Gönder")}
              title={t("Gönder")}
              >
                <Send size={17}/>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="composer-disclaimer">
        <span>
          <LockKeyhole size={12} /> {t("Hesabına özel çalışma alanı")}
        </span>
        <span>{t("Yanıtlar yapay zekâ tarafından oluşturulur; önemli bilgileri doğrula.")}</span>
      </div>
    </div>
  );
}
