import dynamic from "next/dynamic";
const QuickSettings=dynamic(()=>import("./QuickAnswers").then(m=>m.QuickSettings),{ssr:false});
import {useInterfaceLanguage,LanguageSwitch} from "./InterfaceLanguage";
import { useRef } from "react";
import { Moon, Sun, Volume2 } from "lucide-react";
import type { Prefs } from "../types/nexus";
import {APPEARANCE_ACCENTS,normalizeAppearance} from "../lib/core/appearance";
import {normalizeChatSpendingPreference} from "../lib/core/chat-spending";


type Props = {
  accountId?:string;
  prefs: Prefs;
  onUpdatePrefs: (updater: (prev: Prefs) => Prefs) => void;
};

export function GeneralSettings({ accountId, prefs, onUpdatePrefs }: Props) {
 const {t,language}=useInterfaceLanguage();
  const promptBeforeEdit = useRef("");
  const promptVersions=(Array.isArray(prefs.promptVersions)?prefs.promptVersions:[]).filter(v=>v&&typeof v.id==="string"&&typeof v.text==="string"&&typeof v.createdAt==="number").slice(0,12);

  const en=language==="en";
  const appearance=normalizeAppearance(prefs.appearance);
  const accentNames={default:"Default",ocean:"Ocean",lavender:"Lavender",sage:"Sage"};
  const limit=normalizeChatSpendingPreference(prefs.chatSpendingPreference);
  const budgetLabel=limit==="capped"?t("Standart istek sınırı"):limit==="account_budget"?t("Mevcut hesap bütçesi"):t("Henüz seçilmedi");
  return (
    <div className="settings-card-stack simple-preferences">
      <section className="settings-card">
        <div className="preference-row"><span className="setting-label">{t("Arayüz dili")}</span><LanguageSwitch/></div>
        <div className="preference-row">
      <span className="setting-label" id="theme-label">{t("Tema")}</span>
      <div className="segmented" role="group" aria-labelledby="theme-label">
        <button
          type="button"
          className={prefs.theme === "dark" ? "active" : ""}
          aria-pressed={prefs.theme==="dark"}
          onClick={() => onUpdatePrefs((p) => ({ ...p, theme: "dark" }))}
        >
          <Moon size={15} /> {t("Koyu")}
        </button>
        <button
          type="button"
          className={prefs.theme === "light" ? "active" : ""}
          aria-pressed={prefs.theme==="light"}
          onClick={() => onUpdatePrefs((p) => ({ ...p, theme: "light" }))}
        >
          <Sun size={15} /> {t("Açık")}
        </button>
      </div>

        </div>
      </section>
      <section className="settings-card">
      <div className="setting-label" id="appearance-accent-label">{t("Vurgu rengi")}</div>
      <div className="appearance-options" role="group" aria-labelledby="appearance-accent-label">
        {APPEARANCE_ACCENTS.map(({id,label})=><button key={id} type="button" className="appearance-choice" aria-pressed={appearance.accent===id} onClick={()=>onUpdatePrefs(p=>({...p,appearance:{...normalizeAppearance(p.appearance),accent:id}}))}><span className="appearance-swatch" data-swatch={id} aria-hidden="true"/>{en?accentNames[id]:label}</button>)}
      </div>
      <div className="setting-label" id="appearance-density-label">{t("Sohbet yoğunluğu")}</div>
      <div className="appearance-options" role="group" aria-labelledby="appearance-density-label">
        {(["comfortable","compact"] as const).map(density=><button key={density} type="button" className="appearance-choice" aria-pressed={appearance.density===density} onClick={()=>onUpdatePrefs(p=>({...p,appearance:{...normalizeAppearance(p.appearance),density}}))}>{density==="compact"?t("Kompakt"):t("Rahat")}</button>)}
      </div>
      <label className="memory-toggle"><span>{t("Animasyonları azalt")}</span><input type="checkbox" checked={appearance.motion==="reduced"} onChange={e=>onUpdatePrefs(p=>({...p,appearance:{...normalizeAppearance(p.appearance),motion:e.target.checked?"reduced":"system"}}))}/></label>
      </section>
      <details className="settings-card preference-fold">
        <summary>{en?"Responses and voice":"Yanıtlar ve ses"}</summary>
      <div className="setting-label" id="reply-length">{t("Yanıt uzunluğu")}</div>
      <div className="segmented three" role="group" aria-labelledby="reply-length">
        <button
          type="button"
          className={prefs.style === "concise" ? "active" : ""}
          aria-pressed={prefs.style === "concise"}
          onClick={() => onUpdatePrefs((p) => ({ ...p, style: "concise" }))}
        >
          {t("Kısa")}
        </button>
        <button
          type="button"
          className={prefs.style === "balanced" ? "active" : ""}
          aria-pressed={prefs.style === "balanced"}
          onClick={() => onUpdatePrefs((p) => ({ ...p, style: "balanced" }))}
        >
          {t("Dengeli")}
        </button>
        <button
          type="button"
          className={prefs.style === "detailed" ? "active" : ""}
          aria-pressed={prefs.style === "detailed"}
          onClick={() => onUpdatePrefs((p) => ({ ...p, style: "detailed" }))}
        >
          {t("Detaylı")}
        </button>
      </div>

      <div className="setting-label spaced" id="reply-tone">{t("Konuşma tonu")}</div>
      <div className="segmented three" role="group" aria-labelledby="reply-tone">
        <button
          type="button"
          className={prefs.tone === "natural" ? "active" : ""}
          aria-pressed={prefs.tone === "natural"}
          onClick={() => onUpdatePrefs((p) => ({ ...p, tone: "natural" }))}
        >
          {t("Doğal")}
        </button>
        <button
          type="button"
          className={prefs.tone === "friendly" ? "active" : ""}
          aria-pressed={prefs.tone === "friendly"}
          onClick={() => onUpdatePrefs((p) => ({ ...p, tone: "friendly" }))}
        >
          {t("Samimi")}
        </button>
        <button
          type="button"
          className={prefs.tone === "professional" ? "active" : ""}
          aria-pressed={prefs.tone === "professional"}
          onClick={() => onUpdatePrefs((p) => ({ ...p, tone: "professional" }))}
        >
          {t("Profesyonel")}
        </button>
      </div>

      <label className="setting-label">
        {t("Düşünme profili")}
        <select value={prefs.thinkingMode} onChange={e => {
          const mode = e.target.value;
          if (mode === "fast" || mode === "balanced" || mode === "deep")
            onUpdatePrefs(p => ({ ...p, thinkingMode: mode }));
        }}>
          <option value="fast">{t("Hızlı")}</option>
          <option value="balanced">{t("Dengeli")}</option>
          <option value="deep">{t("Derin analiz")}</option>
        </select>
      </label>
      <label htmlFor="creativity" className="setting-label spaced">
        {t("Yaratıcılık seviyesi")}{" "}
        <b className="value-label">{Math.round(prefs.temperature * 100)}%</b>
      </label>
      <input
        id="creativity" className="range-input"
        type="range"
        min="0"
        max="100"
        value={Math.round(prefs.temperature * 100)}
        onChange={(e) =>
          onUpdatePrefs((p) => ({ ...p, temperature: Number(e.target.value) / 100 }))
        }
      />

      <label className="toggle-setting">
        <span>
          <Volume2 size={16} /> {t("Yanıtları otomatik seslendir")}
        </span>
        <input
          type="checkbox"
          checked={prefs.voiceResponses}
          onChange={(e) =>
            onUpdatePrefs((p) => ({ ...p, voiceResponses: e.target.checked }))
          }
        />
      </label>

      </details>
      <details className="settings-card preference-fold">
        <summary>{t("Sohbet harcama sınırı")}<small>{budgetLabel}</small></summary>
      <label className="setting-label">
        {t("Sohbet harcama sınırı")}
        <select value={normalizeChatSpendingPreference(prefs.chatSpendingPreference)??""} onChange={e=>{
          const choice=normalizeChatSpendingPreference(e.target.value);
          if(choice)onUpdatePrefs(p=>({...p,chatSpendingPreference:choice}));
        }}>
          <option value="" disabled>{t("Henüz seçilmedi")}</option>
          <option value="capped">{t("Standart istek sınırı")}</option>
          <option value="account_budget">{t("Mevcut hesap bütçesi")}</option>
        </select>
      </label>
      <p className="settings-description">{t("Standart istek sınırı Pro aylık hakkının %20’sine, Pro Plus hakkının %8’ine eşittir. Hesap bütçesi seçeneği bu sınırı kaldırır. 5 saatlik ve haftalık limitler geçerli kalır. Günlük limit, bakiye, model erişimi ve güvenlik kontrolleri değişmez. Ücretsiz modeller için ücretli erişim açılmaz. Sağlayıcının gerçek faturası tahmini rezervasyondan farklı olabilir.")}</p>

      </details>
      <details className="settings-card preference-fold">
        <summary>{t("Kişisel sistem talimatı")}</summary>
        <label htmlFor="personal-instructions" className="setting-label">{en?"Instructions for NEXUS":"NEXUS için talimatlar"}</label>
      <textarea id="personal-instructions"
        className="memory-textarea"
        value={prefs.systemPrompt}
        onFocus={()=>{promptBeforeEdit.current=prefs.systemPrompt}}
        onBlur={e=>{const previous=promptBeforeEdit.current;const next=e.currentTarget.value.slice(0,1800);if(prefs.intelligenceMode!=="manual"&&previous!==next&&next.trim())onUpdatePrefs(p=>{const versions=Array.isArray(p.promptVersions)?p.promptVersions:[];if(versions[0]?.text===next)return p;const entries=[{id:crypto.randomUUID(),text:next,createdAt:Date.now()},...(previous.trim()&&versions[0]?.text!==previous?[{id:crypto.randomUUID(),text:previous.slice(0,1800),createdAt:Date.now()}]:[]),...versions];return {...p,promptVersions:entries.slice(0,12)}})}}
        onChange={(e) =>
          onUpdatePrefs((p) => ({ ...p, systemPrompt: e.target.value.slice(0, 1800) }))
        }
        placeholder={t("NEXUS'un yanıtlarında uymasını istediğin ek tercihleri yaz…")}
      />
      <button type="button" disabled={!prefs.systemPrompt.trim()} onClick={()=>onUpdatePrefs(p=>({...p,promptVersions:[{id:crypto.randomUUID(),text:p.systemPrompt.slice(0,1800),createdAt:Date.now()},...promptVersions].slice(0,12)}))}>{t("Talimat sürümünü kaydet")}</button>
      {promptVersions.length>0&&<details><summary>{t("Talimat geçmişi")} ({promptVersions.length})</summary>{promptVersions.map(v=><div key={v.id} style={{padding:"8px 0"}}><small>{new Date(v.createdAt).toLocaleString(en?"en-US":"tr-TR")} · {v.text.slice(0,90)}</small><div><button type="button" onClick={()=>onUpdatePrefs(p=>({...p,systemPrompt:v.text.slice(0,1800)}))}>{t("Geri yükle")}</button> <button type="button" onClick={()=>onUpdatePrefs(p=>({...p,promptVersions:promptVersions.filter(x=>x.id!==v.id)}))}>{t("Sürümü sil")}</button></div></div>)}</details>}
      </details>
      <section className="settings-card">
      <label className="setting-label"><span>{t("Web erişimine izin ver")}</span><input type="checkbox" checked={prefs.webAccess!==false} onChange={e=>onUpdatePrefs(p=>({...p,webAccess:e.target.checked,webSearch:e.target.checked?p.webSearch:false}))}/></label>
      <details className="preference-fold">
        <summary>{en?"Search and data sharing":"Arama ve veri paylaşımı"}</summary>
      <p className="settings-description">{t("İkinci araştırma ek kota ve sağlayıcı kredisi kullanabilir. Web erişimi iznini ve hafıza gizlilik tercihlerini kontrol edebilirsin.")}</p>
      <label className="setting-label"><span>{t("GEM anlamsal arama (soru ve belge parçalarının embedding sağlayıcısına gönderilmesine izin ver)")}</span><input type="checkbox" checked={prefs.semanticEmbeddings===true} onChange={e=>onUpdatePrefs(p=>({...p,semanticEmbeddings:e.target.checked}))}/></label>
      <small>{t("Varsayılan kapalıdır. Sunucu sağlayıcısı yapılandırılmadığında yerel belge araması kullanılır.")}</small>
      </details>
      </section>
      {accountId&&<details className="preference-fold">
        <summary>{en?"Quick answers":"Hızlı yanıtlar"}</summary>
        <QuickSettings key={accountId} account={accountId} en={en}/>
      </details>}
    </div>
  );
}
