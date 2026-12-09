"use client";

import {useState} from "react";
import {MEMORY_RECORD_LIMIT,addMemoryRecord,memoryConflicts,approveMemoryRecord,editMemoryRecord} from "../lib/workspace/memory-records";
import {Check, Pencil, Plus, Trash2, X} from "lucide-react";
import type {MemoryCategory, Prefs} from "../types/nexus";

type MemorySettingsProps = {
  prefs: Prefs;
  onUpdate: (update: (prefs: Prefs) => Prefs) => void;
  onAdd: (text: string, category: MemoryCategory, approved: boolean) => void;
};

const modes = [
  {id: "hybrid", label: "Akıllı", hint: "Onaylı kayıtları kullanır ve sohbetten öneri çıkarır."},
  {id: "manual", label: "Manuel", hint: "Yalnızca onaylı kayıtları kullanır."},
  {id: "off", label: "Kapalı", hint: "Hafıza kayıtlarının kullanımını durdurur."},
] as const;
const categories: MemoryCategory[] = ["Profil", "Tercih", "Hedef", "Proje", "Diğer"];

export function MemorySettings({prefs, onUpdate, onAdd}: MemorySettingsProps) {
  const [view, setView] = useState<"saved" | "pending">("saved");
  const [draft, setDraft] = useState("");
  const [reviewNotice,setReviewNotice]=useState("");
  const [category, setCategory] = useState<MemoryCategory>("Diğer");
  const [edit, setEdit] = useState<{id: string; text: string} | null>(null);
  const savedCount = prefs.memoryItems.filter(item => item.approved).length;
  const hybrid = prefs.memoryMode === "hybrid";
  const records = prefs.memoryItems
    .filter(item => item.approved === (view === "saved"))
    .sort((a, b) => b.createdAt - a.createdAt);

  function saveEdit() {
    if (!edit) return;
    const text = edit.text.trim().replace(/\s+/g, " ");
    if (!text) return;
    const target=prefs.memoryItems.find(item=>item.id===edit.id);
    if(!target)return;
    if(target.approved&&memoryConflicts(prefs.memoryItems,{...target,text}).length){
      setReviewNotice("Bu bilgi başka bir onaylı profil kaydıyla çelişiyor. Önce ilgili kaydı düzenle veya kaldır.");return;
    }
    if(editMemoryRecord(prefs.memoryItems,edit.id,text)===prefs.memoryItems){
      setReviewNotice("Kayıt değiştirilemedi; aynı metin zaten mevcut olabilir.");return;
    }
    onUpdate(p=>({...p,memoryItems:editMemoryRecord(p.memoryItems,edit.id,text)}));
    setReviewNotice("");
    setEdit(null);
  }

  return <div className="memory-settings">
    <section className="memory-panel" aria-labelledby="memory-mode-title">
      <h3 id="memory-mode-title">Memory 4.0 — Sohbet hafızası</h3>
      <p>Onayladığın kayıtlar, ilgili sorularda yanıtları kişiselleştirmek için kullanılır. Türkçe yaş, isim, spor ve benzeri profil ifadeleri farklı çekimleriyle eşleştirilir. Birden fazla bilgiyi ayrı kayıtlar olarak eklemek eşleştirmeyi kolaylaştırır.</p>
      <div className="memory-mode-group" role="group" aria-label="Hafıza modu">
        {modes.map(mode => <button key={mode.id} type="button" aria-pressed={prefs.memoryMode === mode.id}
          onClick={() => onUpdate(p => ({...p, memoryMode: mode.id}))}>
          <b>{mode.label}</b><span>{mode.hint}</span>
        </button>)}
      </div>
      <details className="memory-options">
        <summary>Sohbet bağlamı ve öneriler</summary>
        <label className="memory-toggle">
          <span><b>Otomatik öneriler</b><small>Akıllı modda sohbetten yeni hafıza önerileri çıkarır.</small></span>
          <input type="checkbox" checked={hybrid && prefs.autoMemoryExtract} disabled={!hybrid}
            onChange={e => onUpdate(p => ({...p, autoMemoryExtract: e.target.checked}))}/>
        </label>
        <label className="memory-toggle">
          <span><b>OpenAI anlamsal hafıza (deneysel)</b><small>Yalnızca açıkça onayladığın kayıtlar ve mevcut kısa soru, eşleştirme için OpenAI'ye gönderilebilir. Proje ve Gem içerikleri gönderilmez. Şimdilik yöneticiye özel; her eşleştirme günlük bütçeden $0.002 rezerv alır. Kapalıysa yerel eşleştirme kullanılır.</small></span>
          <input type="checkbox" checked={hybrid && prefs.openaiMemory===true} disabled={!hybrid}
            onChange={e=>onUpdate(p=>({...p,openaiMemory:e.target.checked}))}/>
        </label>
        <label className="memory-toggle">
          <span><b>Önceki sohbetleri tara</b><small>Akıllı modda ilgili eski sohbet parçaları modelle paylaşılabilir. Projelerde arama aynı projeyle sınırlıdır.</small></span>
          <input type="checkbox" checked={hybrid && prefs.historyRecall === true} disabled={!hybrid}
            onChange={e => onUpdate(p => ({...p, historyRecall: e.target.checked}))}/>
        </label>
        <label className="memory-toggle">
          <span><b>Uzun sohbetleri özetle</b><small>Gerektiğinde açık sohbetin eski mesajlarını kısaltır ve son 12 mesajı korur.</small></span>
          <input type="checkbox" checked={prefs.smartContext !== false}
            onChange={e => onUpdate(p => ({...p, smartContext: e.target.checked}))}/>
        </label>
      </details>
    </section>

    <section className="memory-panel" aria-labelledby="memory-records-title">
      <h3 id="memory-records-title">Hafıza kayıtları ({prefs.memoryItems.length}/{MEMORY_RECORD_LIMIT})</h3>
      {prefs.memoryItems.length>=MEMORY_RECORD_LIMIT&&<p role="status">Hafıza dolu. Yeni kayıt için bir kaydı sil veya mevcut öneriyi onayla. Mevcut kayıtlar otomatik olarak silinmez.</p>}
      <form className="memory-form" onSubmit={e => {
        e.preventDefault();
        if (!draft.trim()) return;
        const candidate={id:"",text:draft,category,approved:true,createdAt:0};
        if(memoryConflicts(prefs.memoryItems,candidate).length){
          setReviewNotice("Yeni bilgi mevcut onaylı profil kaydıyla çelişiyor. Önce ilgili kaydı düzenle veya kaldır.");return;
        }
        if(addMemoryRecord(prefs.memoryItems,candidate)===prefs.memoryItems){
          setReviewNotice("Yeni kayıt eklenemedi: hafıza dolu veya bilgi zaten kayıtlı.");return;
        }
        setReviewNotice("");
        onAdd(draft, category, true);
        setDraft("");
        setView("saved");
      }}>
        <label className="memory-new-text">
          <span>Yeni kayıt</span>
          <input value={draft} onChange={e => setDraft(e.target.value)} maxLength={240} placeholder="Örn. Kısa yanıtları tercih ederim." />
        </label>
        <label><span>Kategori</span><select value={category}
          onChange={e => setCategory(e.target.value as MemoryCategory)}>
          {categories.map(item => <option key={item}>{item}</option>)}
        </select></label>
        <button type="submit" className="memory-primary" disabled={!draft.trim()}><Plus size={16}/> Ekle</button>
      </form>
      {reviewNotice&&<p role="status">{reviewNotice}</p>}
      <div className="segmented memory-views" role="group" aria-label="Hafıza kayıtlarını filtrele">
        <button type="button" className={view === "saved" ? "active" : ""} aria-pressed={view === "saved"}
          onClick={() => setView("saved")}>Onaylı ({savedCount})</button>
        <button type="button" className={view === "pending" ? "active" : ""} aria-pressed={view === "pending"}
          onClick={() => setView("pending")}>Öneriler ({prefs.memoryItems.length - savedCount})</button>
      </div>
      {records.length === 0 && <p className="memory-no-records" role="status">
        {view === "saved" ? "Henüz onaylı kayıt yok." : "Onay bekleyen öneri yok."}
      </p>}
      <div className="memory-records">
        {records.map(item => <article className="memory-entry" key={item.id}>
          <div className="memory-entry-main">
            <div><span className="memory-category">{item.category}</span>
              <span className="memory-date">{new Date(item.createdAt).toLocaleDateString("tr-TR")}</span></div>
            {edit?.id === item.id ? <input className="memory-edit" aria-label="Kayıt metni" value={edit.text}
              autoFocus maxLength={240} onChange={e => setEdit({...edit, text: e.target.value})}
              onKeyDown={e => {
                if (e.key === "Enter") saveEdit();
                if (e.key === "Escape") { e.stopPropagation(); setEdit(null); }
              }}/> : <p>{item.text}</p>}
          </div>
          {memoryConflicts(prefs.memoryItems,item).length>0&&<p role="status">Onaylı profil bilgisiyle çelişiyor. İlgili kayıtları gözden geçir.</p>}
          <div className="memory-actions">
            {edit?.id === item.id ? <>
              <button type="button" onClick={saveEdit} disabled={!edit.text.trim()}><Check size={14}/> Kaydet</button>
              <button type="button" onClick={() => setEdit(null)}><X size={14}/> Vazgeç</button>
            </> : <>
              {!item.approved && <button type="button" disabled={memoryConflicts(prefs.memoryItems,item).length>0} onClick={() => {
                if(approveMemoryRecord(prefs.memoryItems,item.id)===prefs.memoryItems){
                  setReviewNotice("Öneri onaylanamadı. Aynı bilgi zaten kayıtlı olabilir.");return;
                }
                onUpdate(p=>({...p,memoryItems:approveMemoryRecord(p.memoryItems,item.id)}));
                setReviewNotice("");
              }}><Check size={14}/> Onayla</button>}
              <button type="button" onClick={() => setEdit({id: item.id, text: item.text})}><Pencil size={14}/> Düzenle</button>
              <button type="button" className="memory-remove" onClick={() => onUpdate(p => ({
                ...p, memoryItems: p.memoryItems.filter(entry => entry.id !== item.id),
              }))}><Trash2 size={14}/> {item.approved ? "Sil" : "Reddet"}</button>
            </>}
          </div>
        </article>)}
      </div>
      {prefs.memoryItems.length > 0 && <button type="button" className="clear-memory-button" onClick={() => {
        if (window.confirm("Tüm hafıza kayıtları ve öneriler silinsin mi?")) onUpdate(p => ({...p, memoryItems: []}));
      }}><Trash2 size={14}/> Tüm hafızayı temizle</button>}
    </section>
  </div>;
}
