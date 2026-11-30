"use client";

import { type RefObject, useEffect, useRef } from "react";
import {
  Activity,
  BarChart3,
  Brain,
  CheckCheck,
  CircleHelp,
  Code2,
  Download,
  Globe,
  LogOut,
  Moon,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
  Volume2,
  X,
} from "lucide-react";

import { EMPTY_USAGE_STATS, MemoryCategory, ModelInfo, Prefs } from "../types/nexus";
import { MemorySettings } from "./MemorySettings";

type SettingsModalProps = {
  isAdmin: boolean;
  accountPlan: "free"|"pro"|null;
  tab: "general" | "gems" | "memory" | "analytics" | "account" | "system";
  onChangeTab: (tab: "general" | "gems" | "memory" | "analytics" | "account" | "system") => void;
  onClose: () => void;
  prefs: Prefs;
  onUpdatePrefs: (updater: (prev: Prefs) => Prefs) => void;
  models: ModelInfo[];
  modelsError: string;
  provider: string;
  configured: boolean;
  isGroqProvider: boolean;
  chatsCount: number;
  email: string;
  importRef: RefObject<HTMLInputElement | null>;
  onExportAll: () => void;
  onImportBackup: (file?: File) => void;
  onClearAllChats: () => void;
  onLogout: () => void;
  onAddMemory: (text: string, category: MemoryCategory, approved?: boolean) => void;
};

export function SettingsModal({
  isAdmin,
  accountPlan,
  tab,
  onChangeTab,
  onClose,
  prefs,
  onUpdatePrefs,
  models,
  modelsError,
  provider,
  configured,
  isGroqProvider,
  chatsCount,
  email,
  importRef,
  onExportAll,
  onImportBackup,
  onClearAllChats,
  onLogout,
  onAddMemory,
}: SettingsModalProps) {
  const dialog = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const promptBeforeEdit=useRef("");
  useEffect(() => {
    const previousFocus = document.activeElement;
    closeButton.current?.focus();
    return () => { if (previousFocus instanceof HTMLElement) previousFocus.focus(); };
  }, []);
  const promptVersions=(Array.isArray(prefs.promptVersions)?prefs.promptVersions:[]).filter(v=>v&&typeof v.id==="string"&&typeof v.text==="string"&&typeof v.createdAt==="number").slice(0,12);
  const approvedMemory = prefs.memoryItems.filter((m) => m.approved);
  const stats = prefs.usageStats || EMPTY_USAGE_STATS;
  const totalTokens = stats.totalPromptTokens + stats.totalCompletionTokens;
  const modelEntries = Object.entries(stats.byModel || {}).sort(
    (a, b) => b[1].tokens - a[1].tokens
  );

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section ref={dialog} className="settings-dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title"
        onKeyDown={event => {
          if (event.key === "Escape") { event.stopPropagation(); onClose(); }
          if (event.key !== "Tab") return;
          const controls = [...(dialog.current?.querySelectorAll<HTMLElement>(
            "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, a[href]",
          ) ?? [])].filter(item => item.offsetParent !== null);
          const edge = event.shiftKey ? controls.at(-1) : controls[0];
          const otherEdge = event.shiftKey ? controls[0] : controls.at(-1);
          if (document.activeElement === otherEdge && edge) { event.preventDefault(); edge.focus(); }
        }}>
        <header className="settings-header">
          <div>
            <h2 id="settings-title">Ayarlar</h2>
          </div>
          <button ref={closeButton} type="button" className="icon-button" aria-label="Ayarları kapat" onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <div className="settings-body">
          <nav className="settings-nav" aria-label="Ayarlar bölümleri">
            <button
              type="button"
              className={tab === "general" ? "selected" : ""}
              aria-current={tab === "general" ? "true" : undefined}
              onClick={() => onChangeTab("general")}
            >
              <SlidersHorizontal size={16} /> Genel
            </button>
            <button
              type="button"
              className={tab === "memory" ? "selected" : ""}
              aria-current={tab === "memory" ? "true" : undefined}
              onClick={() => onChangeTab("memory")}
            >
              <Brain size={16} /> Hafıza <span>{approvedMemory.length}</span>
            </button>
            <button
              type="button"
              className={tab === "analytics" ? "selected" : ""}
              aria-current={tab === "analytics" ? "true" : undefined}
              onClick={() => onChangeTab("analytics")}
            >
              <BarChart3 size={16} /> Analitik
            </button>
            <button
              type="button"
              className={tab === "account" ? "selected" : ""}
              aria-current={tab === "account" ? "true" : undefined}
              onClick={() => onChangeTab("account")}
            >
              <ShieldCheck size={16} /> Hesap ve veri
            </button>
            <button
              type="button"
              className={tab === "system" ? "selected" : ""}
              aria-current={tab === "system" ? "true" : undefined}
              onClick={() => onChangeTab("system")}
            >
              <Activity size={16} /> Sistem
            </button>
            <button type="button" onClick={()=>window.location.assign("/workspace")}><Globe size={16}/> Çalışma alanı</button>
            {isAdmin && (
              <button type="button" onClick={() => window.location.assign("/admin")}>
                <ShieldCheck size={16} /> Yönetici Paneli
              </button>
            )}
          </nav>

          <div className="settings-content">
            {tab === "general" && (
              <>
                <div className="settings-section-title">GÖRÜNÜM</div>
                <label className="setting-label">Tema</label>
                <div className="segmented">
                  <button
                    type="button"
                    className={prefs.theme === "dark" ? "active" : ""}
                    onClick={() => onUpdatePrefs((p) => ({ ...p, theme: "dark" }))}
                  >
                    <Moon size={15} /> Koyu
                  </button>
                  <button
                    type="button"
                    className={prefs.theme === "light" ? "active" : ""}
                    onClick={() => onUpdatePrefs((p) => ({ ...p, theme: "light" }))}
                  >
                    <Sun size={15} /> Açık
                  </button>
                </div>

                <div className="setting-divider" />
                <div className="settings-section-title">YANIT TERCİHLERİ</div>
                <label className="setting-label">Yanıt uzunluğu</label>
                <div className="segmented three">
                  <button
                    type="button"
                    className={prefs.style === "concise" ? "active" : ""}
                    onClick={() => onUpdatePrefs((p) => ({ ...p, style: "concise" }))}
                  >
                    Kısa
                  </button>
                  <button
                    type="button"
                    className={prefs.style === "balanced" ? "active" : ""}
                    onClick={() => onUpdatePrefs((p) => ({ ...p, style: "balanced" }))}
                  >
                    Dengeli
                  </button>
                  <button
                    type="button"
                    className={prefs.style === "detailed" ? "active" : ""}
                    onClick={() => onUpdatePrefs((p) => ({ ...p, style: "detailed" }))}
                  >
                    Detaylı
                  </button>
                </div>

                <label className="setting-label spaced">Konuşma tonu</label>
                <div className="segmented three">
                  <button
                    type="button"
                    className={prefs.tone === "natural" ? "active" : ""}
                    onClick={() => onUpdatePrefs((p) => ({ ...p, tone: "natural" }))}
                  >
                    Doğal
                  </button>
                  <button
                    type="button"
                    className={prefs.tone === "friendly" ? "active" : ""}
                    onClick={() => onUpdatePrefs((p) => ({ ...p, tone: "friendly" }))}
                  >
                    Samimi
                  </button>
                  <button
                    type="button"
                    className={prefs.tone === "professional" ? "active" : ""}
                    onClick={() => onUpdatePrefs((p) => ({ ...p, tone: "professional" }))}
                  >
                    Profesyonel
                  </button>
                </div>

                <div className="setting-divider" />
                <div className="settings-section-title">YANIT VE DÜŞÜNME</div>
                <label className="setting-label">
                  Düşünme profili
                  <select value={prefs.thinkingMode} onChange={e => {
                    const mode = e.target.value;
                    if (mode === "fast" || mode === "balanced" || mode === "deep")
                      onUpdatePrefs(p => ({ ...p, thinkingMode: mode }));
                  }}>
                    <option value="fast">Hızlı</option>
                    <option value="balanced">Dengeli</option>
                    <option value="deep">Derin analiz</option>
                  </select>
                </label>
                <p className="settings-model-summary">Model seçimini sohbetin üstündeki menüden yapabilirsin.</p>

                <label className="setting-label spaced">
                  Yaratıcılık seviyesi{" "}
                  <b className="value-label">{Math.round(prefs.temperature * 100)}%</b>
                </label>
                <input
                  className="range-input"
                  type="range"
                  min="0"
                  max="100"
                  value={Math.round(prefs.temperature * 100)}
                  onChange={(e) =>
                    onUpdatePrefs((p) => ({ ...p, temperature: Number(e.target.value) / 100 }))
                  }
                />

                <div className="setting-divider" />
                <div className="settings-section-title">GELİŞMİŞ ARAÇLAR</div>
                <p className="settings-description">Ücretli web eklentisi kapalı. Ücretsiz akademik araştırma ve Code Lab için çalışma alanını kullan.</p>
                <button type="button" className="done-button" onClick={()=>window.location.assign("/workspace")}><Globe size={15}/> Çalışma alanını aç</button>
                <label className="toggle-setting">
                  <span>
                    <Volume2 size={16} /> Yanıtları otomatik seslendir
                  </span>
                  <input
                    type="checkbox"
                    checked={prefs.voiceResponses}
                    onChange={(e) =>
                      onUpdatePrefs((p) => ({ ...p, voiceResponses: e.target.checked }))
                    }
                  />
                </label>

                <label className="setting-label spaced">Kişisel sistem talimatı</label>
                <textarea
                  className="memory-textarea"
                  value={prefs.systemPrompt}
                  onFocus={()=>{promptBeforeEdit.current=prefs.systemPrompt}}
                  onBlur={e=>{const previous=promptBeforeEdit.current;const next=e.currentTarget.value.slice(0,1800);if(prefs.intelligenceMode!=="manual"&&previous!==next&&next.trim())onUpdatePrefs(p=>{const versions=Array.isArray(p.promptVersions)?p.promptVersions:[];if(versions[0]?.text===next)return p;const entries=[{id:crypto.randomUUID(),text:next,createdAt:Date.now()},...(previous.trim()&&versions[0]?.text!==previous?[{id:crypto.randomUUID(),text:previous.slice(0,1800),createdAt:Date.now()}]:[]),...versions];return {...p,promptVersions:entries.slice(0,12)}})}}
                  onChange={(e) =>
                    onUpdatePrefs((p) => ({ ...p, systemPrompt: e.target.value.slice(0, 1800) }))
                  }
                  placeholder="NEXUS'un yanıtlarında uymasını istediğin ek tercihleri yaz…"
                />
                <button type="button" disabled={!prefs.systemPrompt.trim()} onClick={()=>onUpdatePrefs(p=>({...p,promptVersions:[{id:crypto.randomUUID(),text:p.systemPrompt.slice(0,1800),createdAt:Date.now()},...promptVersions].slice(0,12)}))}>Talimat sürümünü kaydet</button>
                {promptVersions.length>0&&<details><summary>Talimat geçmişi ({promptVersions.length})</summary>{promptVersions.map(v=><div key={v.id} style={{padding:"8px 0"}}><small>{new Date(v.createdAt).toLocaleString("tr-TR")} · {v.text.slice(0,90)}</small><div><button type="button" onClick={()=>onUpdatePrefs(p=>({...p,systemPrompt:v.text.slice(0,1800)}))}>Geri yükle</button> <button type="button" onClick={()=>onUpdatePrefs(p=>({...p,promptVersions:promptVersions.filter(x=>x.id!==v.id)}))}>Sürümü sil</button></div></div>)}</details>}
                <div className="settings-section-title">AKILLI ALTYAPI</div>
                <label className="setting-label"><span>GEM anlamsal arama (soru ve belge parçalarının embedding sağlayıcısına gönderilmesine izin ver)</span><input type="checkbox" checked={prefs.semanticEmbeddings===true} onChange={e=>onUpdatePrefs(p=>({...p,semanticEmbeddings:e.target.checked}))}/></label>
                <small>Varsayılan kapalıdır. Sunucu sağlayıcısı yapılandırılmadığında yerel belge araması kullanılır.</small>
                <p className="settings-description">Sistem bu bileşenleri isteğe göre yönetir. Durum göstergeleri yapılandırmayı anlatır; canlı sağlayıcı sağlık testi değildir.</p>
                <div aria-label="Altyapı durumları" style={{display:"grid",gap:10}}>
                  {[
                    ["Karar motoru","Niyet ve karmaşıklık analizi"],
                    ["Model yönlendirme","Yetenek, bağlam, fiyat ve ölçülen performans"],
                    ["Hata toleransı","Ücretsiz alternatif ve geçici bekleme"],
                    ["Web araştırması","Kaynak çeşitliliği ve en fazla iki arama"],
                    ["Bağlam optimizasyonu","İlgili kaynakları ve sohbet bağlamını seçer"],
                    ["Arama önbelleği","Hesaba özel, kısa süreli"],
                    ["Yanıt önbelleği","Yalnızca uygun, hafızasız ücretsiz istekler"],
                    ["Bilgi bankası","İlgili belge parçalarının sıralanması"],
                    ["Kredi koruması","Ücretli modele otomatik geçiş yok"],
                    ["Yanıt analitiği","Token, maliyet, süre ve araştırma göstergeleri"],
                  ].map(([name,detail])=><div key={name} style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,padding:"10px 0",borderBottom:"1px solid var(--border, #333)"}}><div style={{minWidth:0}}><b style={{fontSize:14}}>{name}</b><div className="settings-description" style={{margin:0,fontSize:12}}>{detail}</div></div><span style={{fontSize:12,whiteSpace:"nowrap",color:"inherit",opacity:.8}}>Otomatik</span></div>)}
                </div>
                <p className="settings-description">İkinci araştırma ek kota ve sağlayıcı kredisi kullanabilir. Web erişimi iznini ve hafıza gizlilik tercihlerini kontrol edebilirsin.</p>
                <label className="setting-label"><span>Web erişimine izin ver</span><input type="checkbox" checked={prefs.webAccess!==false} onChange={e=>onUpdatePrefs(p=>({...p,webAccess:e.target.checked,webSearch:e.target.checked?p.webSearch:false}))}/></label>
              </>
            )}

            {tab === "memory" && <MemorySettings prefs={prefs} onUpdate={onUpdatePrefs} onAdd={onAddMemory}/>}

            {tab === "analytics" && (
              <>
                <div className="settings-section-title">KULLANIM VE TOKEN ANALİTİĞİ</div>
                <p className="settings-description">
                  Model bazlı mesaj ve tahmini token tüketimi özeti.
                </p>

                <div className="memory-stats">
                  <div>
                    <b>{stats.totalMessages}</b>
                    <span>Toplam Yanıt</span>
                  </div>
                  <div>
                    <b>{totalTokens.toLocaleString("tr-TR")}</b>
                    <span>Tahmini Token</span>
                  </div>
                  <div>
                    <b>{stats.totalImages}</b>
                    <span>Geçmişte üretilen görseller</span>
                  </div>
                </div>

                <label className="setting-label spaced">Model Bazlı Dağılım</label>
                <div className="analytics-model-list">
                  {modelEntries.length > 0 ? (
                    modelEntries.map(([modelName, info]) => {
                      const pct =
                        totalTokens > 0 ? Math.min(100, Math.round((info.tokens / totalTokens) * 100)) : 0;
                      return (
                        <div key={modelName} className="analytics-row">
                          <div className="analytics-row-head">
                            <b>{modelName}</b>
                            <span>
                              {info.messages} yanıt · {info.tokens.toLocaleString("tr-TR")} token
                            </span>
                          </div>
                          <div className="analytics-bar-track">
                            <div className="analytics-bar-fill" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="empty-history">Henüz kullanım verisi kaydedilmedi.</div>
                  )}
                </div>

                <button
                  type="button"
                  className="clear-memory-button"
                  onClick={() =>
                    onUpdatePrefs((p) => ({ ...p, usageStats: EMPTY_USAGE_STATS }))
                  }
                >
                  <Trash2 size={13} /> Sayaçları sıfırla
                </button>
              </>
            )}

            {tab === "account" && (
              <>
                <div className="settings-section-title">HESAP GÜVENLİĞİ</div>
                <div className="account-card">
                  <div className="account-avatar">{email.charAt(0).toUpperCase() || "N"}</div>
                  <div>
                    <b>{email.split("@")[0]}</b>
                    <span>{email}</span>
                    <small>
                      <ShieldCheck size={12} /> Supabase oturumu aktif
                    </small>
                  </div>
                </div>

                <div className="setting-divider" />
                <div className="settings-section-title">ÜYELİK VE KREDİ</div>
                <div className="system-info-row"><span>Hesap planı</span><b>{accountPlan === null ? "Doğrulanamadı" : accountPlan==="pro"?"Pro":"Free"}</b></div>
                <div className="account-actions">
                  <button type="button" onClick={()=>window.location.assign("/plans")}> <ShieldCheck size={15}/> Üyelik ve kullanım</button>
                  <button type="button" onClick={onExportAll}>
                    <Download size={15} /> Tüm verilerimi yedekle (.json)
                  </button>
                  <button type="button" onClick={() => importRef.current?.click()}>
                    <Upload size={15} /> Yedek dosyasını içe aktar
                  </button>
                  <input
                    hidden
                    ref={importRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={(e) => onImportBackup(e.target.files?.[0])}
                  />
                  <button type="button" onClick={onClearAllChats}>
                    <Trash2 size={15} /> Tüm sohbetleri sil
                  </button>
                  <button type="button" className="logout-action" onClick={onLogout}>
                    <LogOut size={15} /> Hesaptan çıkış yap
                  </button>
                </div>
              </>
            )}

            {tab === "system" && (
              <>
                <div className="settings-section-title">SİSTEM DURUMU</div>
                <div className="system-status-card">
                  <span className={`health-dot ${configured ? "" : "offline"}`} />
                  <div>
                    <b>
                      {configured
                        ? "AI bağlantısı yapılandırılmış"
                        : "AI bağlantısı yapılandırılmamış"}
                    </b>
                    <small>
                      {provider} · {prefs.model || "Sunucu varsayılanı"}
                    </small>
                  </div>
                </div>

                {[
                  ["Uygulama sürümü", "NEXUS AI 5.1.2"],
                  ["Hesap oturumu", "Aktif"],
                  ["Hafıza kayıtları", String(prefs.memoryItems.length)],
                  ["Özel Gem sayısı", String(prefs.gems.length)],
                  ["Sohbet sayısı", String(chatsCount)],
                  ["Model kataloğu", `${models.length} model`],
                ].map(([k, v]) => (
                  <div className="system-info-row" key={k}>
                    <span>{k}</span>
                    <b>{v}</b>
                  </div>
                ))}

                {modelsError && <p className="inline-warning">{modelsError}</p>}
                <div className="system-note">
                  <CircleHelp size={15} /> Gem Bilgi Bankası için Supabase SQL Editor üzerinde
                  20261126200000_nexus_32_features.sql betiğinin çalıştırıldığından emin ol.
                </div>
              </>
            )}
          </div>
        </div>

        <footer className="settings-footer">
          <span>
            <CheckCheck size={14} /> Değişiklikler otomatik kaydedilir
          </span>
          <button type="button" className="done-button" onClick={onClose}>
            Tamam
          </button>
        </footer>
      </section>
    </div>
  );
}
