"use client";
import dynamic from "next/dynamic";
const Connections=dynamic(()=>import("./PersonalConnections"),{ssr:false});
import {APP_TITLE} from "../lib/core/app-version";
import {useInterfaceLanguage} from "./InterfaceLanguage";

import {BackupActions,type ImportBackup} from "./BackupActions";
import { InfrastructureDetails } from "./InfrastructureDetails";
import { GeneralSettings } from "./GeneralSettings";
import { useEffect, useRef } from "react";
import {
  Activity,
  BarChart3,
  Brain,
  CheckCheck,
  KeyRound,
  LogOut,
  ShieldCheck,
  SlidersHorizontal,
  Settings2,
  Trash2,
  X,
} from "lucide-react";

import { EMPTY_USAGE_STATS, MemoryCategory, ModelInfo, Prefs } from "../types/nexus";
import { MemorySettings } from "./MemorySettings";
import {MemoryCloudPreview} from "./MemoryCloudPreview";

type SettingsModalProps = {
  memoryKey:string;
  isAdmin: boolean;
  accountId: string;
  accountPlan: "free"|"pro"|null;
  tab: "general" | "gems" | "memory" | "analytics" | "account" | "system" | "connections";
  onChangeTab: (tab: "general" | "gems" | "memory" | "analytics" | "account" | "system" | "connections") => void;
  onClose: () => void;
  prefs: Prefs;
  onUpdatePrefs: (updater: (prev: Prefs) => Prefs) => void;
  models: ModelInfo[];
  modelsError: string;
  provider: string;
  configured: boolean;
  chatsCount: number;
  email: string;
  onExportAll: () => void;
  onImportBackup: ImportBackup;
  onClearAllChats: (scope:"chat"|"work"|"all",english:boolean) => void;
  onLogout: () => void;
  onAddMemory: (text: string, category: MemoryCategory, approved?: boolean) => void;
};

export function SettingsModal({
  memoryKey,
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
  chatsCount,
  email,
  onExportAll,
  onImportBackup,
  onClearAllChats,
  onLogout,
  onAddMemory,
}: SettingsModalProps) {
 const {t,language}=useInterfaceLanguage();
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
      <section ref={dialog} className="settings-dialog settings-compact" role="dialog" aria-modal="true" aria-labelledby="settings-title"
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
          <div className="settings-title-group"><Settings2 size={20} aria-hidden/><h2 id="settings-title">{t("Ayarlar")}</h2></div>
          <button ref={closeButton} type="button" className="icon-button" aria-label={t("Ayarları kapat")} onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <div className="settings-body">
          <nav className="settings-nav" aria-label={t("Ayarlar bölümleri")}>
            {([
              ["general", t("Genel"), SlidersHorizontal],
              ["memory", t("Hafıza"), Brain],
              ["connections",language==="en"?"API Connections":"API Bağlantıları",KeyRound],
              ["analytics", t("Analitik"), BarChart3],
              ["account", t("Hesap ve veri"), ShieldCheck],
              ["system", t("Sistem"), Activity],
            ] as const).map(([id, name, Icon]) => (
              <button key={id} type="button" className={tab === id ? "selected" : ""} aria-label={name} aria-current={tab === id ? "true" : undefined} onClick={() => onChangeTab(id)}>
                <span className="settings-nav-icon"><Icon size={17} aria-hidden/></span>
                <span className="settings-nav-copy"><b>{name}</b></span>
              </button>
            ))}
            {isAdmin && <button type="button" className="settings-nav-admin" onClick={() => window.location.assign("/admin")} aria-label={t("Yönetici Paneli")}>
              <span className="settings-nav-icon"><ShieldCheck size={17} aria-hidden/></span>
              <span className="settings-nav-copy"><b>{t("Yönetici Paneli")}</b></span>
            </button>}
          </nav>

          <div className="settings-content" key={tab}>
            <div className="settings-page-heading">
              <h3>{{connections:language==="en"?"API Connections":"API Bağlantıları",general:t("Genel tercihler"),gems:t("Asistanlar"),memory:t("Hafıza ve kişiselleştirme"),analytics:t("Kullanım analitiği"),account:t("Hesap ve veri"),system:t("Sistem durumu")}[tab]}</h3>
            </div>
            {tab==="connections"&&<Connections key={accountId} account={accountId} selected={prefs.model} choose={model=>onUpdatePrefs(p=>({...p,model}))}/>}
            {tab === "general" && <GeneralSettings accountId={accountId} prefs={prefs} onUpdatePrefs={onUpdatePrefs} />}

            {tab === "memory" && <><MemorySettings key={memoryKey} memoryKey={memoryKey} prefs={prefs} onUpdate={onUpdatePrefs} onAdd={onAddMemory}/><MemoryCloudPreview key={accountId} accountId={accountId} off={prefs.memoryMode==="off"} records={prefs.memoryItems} recall={prefs.cloudMemory===true} onRecall={enabled=>onUpdatePrefs(p=>({...p,cloudMemory:enabled}))}/></>}

            {tab === "analytics" && (
              <>
                <p className="settings-description">
                  {t("Model bazlı mesaj ve tahmini token tüketimi özeti.")}
                </p>

                <div className="memory-stats">
                  <div>
                    <b>{stats.totalMessages}</b>
                    <span>{t("Toplam Yanıt")}</span>
                  </div>
                  <div>
                    <b>{totalTokens.toLocaleString(language==="en"?"en-US":"tr-TR")}</b>
                    <span>{t("Tahmini Token")}</span>
                  </div>
                  <div>
                    <b>{stats.totalImages}</b>
                    <span>{t("Geçmişte üretilen görseller")}</span>
                  </div>
                </div>

                <label className="setting-label spaced">{t("Model Bazlı Dağılım")}</label>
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
                              {info.messages} {language==="en"?"responses":"yanıt"} · {info.tokens.toLocaleString(language==="en"?"en-US":"tr-TR")} token
                            </span>
                          </div>
                          <div className="analytics-bar-track">
                            <div className="analytics-bar-fill" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="empty-history">{t("Henüz kullanım verisi kaydedilmedi.")}</div>
                  )}
                </div>

                <button
                  type="button"
                  className="clear-memory-button"
                  onClick={() =>
                    onUpdatePrefs((p) => ({ ...p, usageStats: EMPTY_USAGE_STATS }))
                  }
                >
                  <Trash2 size={13} /> {t("Sayaçları sıfırla")}
                </button>
              </>
            )}

            {tab === "account" && (
              <>
                <div className="settings-section-title">{t("HESAP GÜVENLİĞİ")}</div>
                <div className="account-card">
                  <div className="account-avatar">{email.charAt(0).toUpperCase() || "N"}</div>
                  <div>
                    <b>{email.split("@")[0]}</b>
                    <span>{email}</span>
                    <small>
                      <ShieldCheck size={12} /> {t("Supabase oturumu aktif")}
                    </small>
                  </div>
                </div>

                <div className="setting-divider" />
                <div className="settings-section-title">{t("ÜYELİK VE KREDİ")}</div>
                <div className="system-info-row"><span>{t("Hesap planı")}</span><b>{accountPlan === null ? t("Doğrulanamadı") : accountPlan==="pro"?"Pro":"Free"}</b></div>
                <div className="account-actions">
                  <button type="button" onClick={()=>window.location.assign("/plans")}> <ShieldCheck size={15}/> {t("Üyelik ve kullanım")}</button>
                  <BackupActions key={accountId} onExport={onExportAll} onImport={onImportBackup} onUpdatePrefs={onUpdatePrefs}/>
                  <details className="preference-fold delete-history">
                    <summary>{language==="en"?"Delete history":"Geçmişi sil"}</summary>
                    {(["chat","work","all"] as const).map(scope=>(
                      <button key={scope} type="button" style={{minHeight:44,whiteSpace:"normal",textAlign:"start"}}
                        onClick={()=>onClearAllChats(scope,language==="en")}>
                        <Trash2 size={15} aria-hidden />
                        {language==="en"
                          ?{chat:"Delete Chat history",work:"Delete Work history",all:"Delete both histories"}[scope]
                          :{chat:"Sohbet geçmişini sil",work:"Çalışma geçmişini sil",all:"Her iki geçmişi de sil"}[scope]}
                      </button>
                    ))}
                  </details>
                  <button type="button" className="logout-action" onClick={onLogout}>
                    <LogOut size={15} /> {t("Hesaptan çıkış yap")}
                  </button>
                </div>
              </>
            )}

            {tab === "system" && (
              <>
                <div className="system-status-card">
                  <span className={`health-dot ${configured ? "" : "offline"}`} />
                  <div>
                    <b>
                      {configured
                        ? t("AI bağlantısı yapılandırılmış")
                        : t("AI bağlantısı yapılandırılmamış")}
                    </b>
                    <small>
                      {provider} · {prefs.model || t("Sunucu varsayılanı")}
                    </small>
                  </div>
                </div>

                {[
                  [t("Uygulama sürümü"), APP_TITLE],
                  [t("Hesap oturumu"), t("Aktif")],
                  [t("Hafıza kayıtları"), String(prefs.memoryItems.length)],
                  [t("Özel Gem sayısı"), String(prefs.gems.length)],
                  [t("Sohbet sayısı"), String(chatsCount)],
                  [t("Model kataloğu"), `${models.length} model`],
                ].map(([k, v]) => (
                  <div className="system-info-row" key={k}>
                    <span>{k}</span>
                    <b>{v}</b>
                  </div>
                ))}

                {modelsError && <p className="inline-warning">{modelsError}</p>}
                <InfrastructureDetails/>
              </>
            )}
          </div>
        </div>

        <footer className="settings-footer">
          <span>
            <CheckCheck size={14} /> {t("Değişiklikler otomatik kaydedilir")}
          </span>
          <button type="button" className="done-button" onClick={onClose}>
            {t("Tamam")}
          </button>
        </footer>
      </section>
    </div>
  );
}
