"use client";
import { GeneralSettings } from "./GeneralSettings";
import { type RefObject, useEffect, useRef } from "react";
import {
  Activity,
  BarChart3,
  Brain,
  CheckCheck,
  CircleHelp,
  Code2,
  Download,
  LogOut,
  ShieldCheck,
  SlidersHorizontal,
  ChevronRight,
  Settings2,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import { EMPTY_USAGE_STATS, MemoryCategory, ModelInfo, Prefs } from "../types/nexus";
import { MemorySettings } from "./MemorySettings";
import {MemoryCloudPreview} from "./MemoryCloudPreview";

type SettingsModalProps = {
  isAdmin: boolean;
  accountId: string;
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
  accountId,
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
  useEffect(() => {
    const previousFocus = document.activeElement;
    closeButton.current?.focus();
    return () => { if (previousFocus instanceof HTMLElement) previousFocus.focus(); };
  }, []);
  useEffect(() => {
    dialog.current?.querySelector('.settings-nav [aria-current="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [tab]);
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
          <div className="settings-title-group">
            <span className="settings-title-icon"><Settings2 size={24}/></span>
            <div><span className="settings-eyebrow">NEXUS · KİŞİSEL ALAN</span><h2 id="settings-title">Ayarlar</h2><p>Deneyimini kendine göre özelleştir.</p></div>
          </div>
          <button ref={closeButton} type="button" className="icon-button" aria-label="Ayarları kapat" onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <div className="settings-body">
          <nav className="settings-nav" aria-label="Ayarlar bölümleri">
            <div className="settings-nav-caption">TERCİHLER</div>
            {([
              ["general", "Genel", "Görünüm ve AI tercihleri", SlidersHorizontal],
              ["memory", "Hafıza", "Kişiselleştirme ve kayıtlar", Brain],
              ["analytics", "Analitik", "Token ve model kullanımı", BarChart3],
              ["account", "Hesap ve veri", "Üyelik, güvenlik ve yedek", ShieldCheck],
              ["system", "Sistem", "Bağlantı ve altyapı", Activity],
            ] as const).map(([id, name, description, Icon]) => (
              <button key={id} type="button" className={tab === id ? "selected" : ""} aria-label={name} aria-current={tab === id ? "true" : undefined} onClick={() => onChangeTab(id)}>
                <span className="settings-nav-icon"><Icon size={19}/></span>
                <span className="settings-nav-copy"><b>{name}</b><small>{description}</small></span>
                {id === "memory" && approvedMemory.length > 0 ? <span className="settings-nav-count">{approvedMemory.length}</span> : <ChevronRight size={15} className="settings-nav-arrow"/>}
              </button>
            ))}
            {isAdmin && <><div className="settings-nav-caption settings-nav-admin">YÖNETİM</div>
              <button type="button" onClick={() => window.location.assign("/admin")} aria-label="Yönetici Paneli">
                <span className="settings-nav-icon"><ShieldCheck size={19}/></span><span className="settings-nav-copy"><b>Yönetici Paneli</b><small>Sistem yönetimi</small></span><ChevronRight size={15} className="settings-nav-arrow"/>
              </button>
            </>}
          </nav>

          <div className="settings-content" key={tab}>
            <div className="settings-page-heading">
              <h3>{{general:"Genel tercihler",gems:"Asistanlar",memory:"Hafıza ve kişiselleştirme",analytics:"Kullanım analitiği",account:"Hesap ve veri",system:"Sistem durumu"}[tab]}</h3>
              <p>{{general:"Görünümü, yanıt tarzını ve AI davranışını düzenle.",gems:"Asistanlarını yönet.",memory:"NEXUS’un hangi bilgileri hatırlayacağını kontrol et.",analytics:"Bu cihazda kayıtlı model ve token istatistiklerini incele.",account:"Üyeliğini, güvenliğini ve verilerini yönet.",system:"Sağlayıcı bağlantısı ve altyapı bilgilerini görüntüle."}[tab]}</p>
            </div>
            {tab === "general" && <GeneralSettings prefs={prefs} onUpdatePrefs={onUpdatePrefs} />}

            {tab === "memory" && <><MemorySettings prefs={prefs} onUpdate={onUpdatePrefs} onAdd={onAddMemory}/><MemoryCloudPreview key={accountId} accountId={accountId} records={prefs.memoryItems} recall={prefs.cloudMemory===true} onRecall={enabled=>onUpdatePrefs(p=>({...p,cloudMemory:enabled}))}/></>}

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
                  ["Uygulama sürümü", "NEXUS AI 7.0 RC.2"],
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
