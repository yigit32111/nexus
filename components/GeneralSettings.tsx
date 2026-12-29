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

  return (
    <div className="settings-card-stack"><section className="settings-card"><div className="nexus-language-setting"><div><div className="setting-label">{t("Arayüz dili")}</div><small>{t("Dil tercihi bu tarayıcıda saklanır.")}</small></div><LanguageSwitch/></div></section>
      {accountId&&<QuickSettings key={accountId} account={accountId} en={language==="en"}/>}
      <section className="settings-card"><div className="settings-section-title">{t("GÖRÜNÜM")}</div>
      <label className="setting-label">{t("Tema")}</label>
      <div className="segmented">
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

      <div className="setting-label spaced" id="appearance-accent-label">{t("Vurgu rengi")}</div>
      <div className="appearance-options" role="group" aria-labelledby="appearance-accent-label">
        {APPEARANCE_ACCENTS.map(({id,label})=><button key={id} type="button" className="appearance-choice" aria-pressed={normalizeAppearance(prefs.appearance).accent===id} onClick={()=>onUpdatePrefs(p=>({...p,appearance:{...normalizeAppearance(p.appearance),accent:id}}))}><span className="appearance-swatch" data-swatch={id} aria-hidden="true"/>{label}</button>)}
      </div>
      <div className="setting-label spaced" id="appearance-density-label">{t("Sohbet yoğunluğu")}</div>
      <div className="appearance-options" role="group" aria-labelledby="appearance-density-label">
        {(["comfortable","compact"] as const).map(density=><button key={density} type="button" className="appearance-choice" aria-pressed={normalizeAppearance(prefs.appearance).density===density} onClick={()=>onUpdatePrefs(p=>({...p,appearance:{...normalizeAppearance(p.appearance),density}}))}>{density==="compact"?t("Kompakt"):t("Rahat")}</button>)}
      </div>
      <label className="memory-toggle"><span>{t("Animasyonları azalt")}</span><input type="checkbox" checked={normalizeAppearance(prefs.appearance).motion==="reduced"} onChange={e=>onUpdatePrefs(p=>({...p,appearance:{...normalizeAppearance(p.appearance),motion:e.target.checked?"reduced":"system"}}))}/></label>
      </section>
      <section className="settings-card">
      <div className="settings-section-title">{t("YANIT TERCİHLERİ")}</div>
      <label className="setting-label">{t("Yanıt uzunluğu")}</label>
      <div className="segmented three">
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

      <label className="setting-label spaced">{t("Konuşma tonu")}</label>
      <div className="segmented three">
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

      </section>
      <section className="settings-card">
      <div className="settings-section-title">{t("YANIT VE DÜŞÜNME")}</div>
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
      <p className="settings-model-summary">{t("Model seçimini sohbetin üstündeki menüden yapabilirsin.")}</p>
      <label className="setting-label">
        {t("Sohbet harcama sınırı")}
        <select value={normalizeChatSpendingPreference(prefs.chatSpendingPreference)??""} onChange={e=>{
          const choice=normalizeChatSpendingPreference(e.target.value);
          if(choice)onUpdatePrefs(p=>({...p,chatSpendingPreference:choice}));
        }}>
          <option value="" disabled>{t("Henüz seçilmedi")}</option>
          <option value="capped">{t("İstek başına 0,40 dolar tavanı")}</option>
          <option value="account_budget">{t("Mevcut hesap bütçesi")}</option>
        </select>
      </label>
      <p className="settings-description">{t("Hesap bütçesi seçeneği 0,40 dolarlık istek tavanını kaldırır; bir yanıt daha pahalı olabilir. Günlük limit, bakiye, model erişimi ve güvenlik kontrolleri değişmez. Ücretsiz modeller için ücretli erişim açılmaz. Sağlayıcının gerçek faturası tahmini rezervasyondan farklı olabilir.")}</p>

      <label className="setting-label spaced">
        {t("Yaratıcılık seviyesi")}{" "}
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

      </section>
      <section className="settings-card">
      <div className="settings-section-title">{t("GELİŞMİŞ ARAÇLAR")}</div>
      <p className="settings-description">{t("Araştırma ve Code Lab, sol menüdeki çalışma alanından açılabilir.")}</p>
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

      <label className="setting-label spaced">{t("Kişisel sistem talimatı")}</label>
      <textarea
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
      {promptVersions.length>0&&<details><summary>{t("Talimat geçmişi")} ({promptVersions.length})</summary>{promptVersions.map(v=><div key={v.id} style={{padding:"8px 0"}}><small>{new Date(v.createdAt).toLocaleString("tr-TR")} · {v.text.slice(0,90)}</small><div><button type="button" onClick={()=>onUpdatePrefs(p=>({...p,systemPrompt:v.text.slice(0,1800)}))}>{t("Geri yükle")}</button> <button type="button" onClick={()=>onUpdatePrefs(p=>({...p,promptVersions:promptVersions.filter(x=>x.id!==v.id)}))}>{t("Sürümü sil")}</button></div></div>)}</details>}
      </section>
      <section className="settings-card"><div className="settings-section-title">{t("AKILLI ALTYAPI")}</div>
      <label className="setting-label"><span>{t("GEM anlamsal arama (soru ve belge parçalarının embedding sağlayıcısına gönderilmesine izin ver)")}</span><input type="checkbox" checked={prefs.semanticEmbeddings===true} onChange={e=>onUpdatePrefs(p=>({...p,semanticEmbeddings:e.target.checked}))}/></label>
      <small>{t("Varsayılan kapalıdır. Sunucu sağlayıcısı yapılandırılmadığında yerel belge araması kullanılır.")}</small>
      <p className="settings-description">{t("Sistem bu bileşenleri isteğe göre yönetir. Durum göstergeleri yapılandırmayı anlatır; canlı sağlayıcı sağlık testi değildir.")}</p>
      <div aria-label={t("Altyapı durumları")} style={{display:"grid",gap:10}}>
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
        ].map(([name,detail])=><div key={name} style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,padding:"10px 0",borderBottom:"1px solid var(--border, #333)"}}><div style={{minWidth:0}}><b style={{fontSize:14}}>{t(name)}</b><div className="settings-description" style={{margin:0,fontSize:12}}>{t(detail)}</div></div><span style={{fontSize:12,whiteSpace:"nowrap",color:"inherit",opacity:.8}}>{t("Otomatik")}</span></div>)}
      </div>
      <p className="settings-description">{t("İkinci araştırma ek kota ve sağlayıcı kredisi kullanabilir. Web erişimi iznini ve hafıza gizlilik tercihlerini kontrol edebilirsin.")}</p>
      <label className="setting-label"><span>{t("Web erişimine izin ver")}</span><input type="checkbox" checked={prefs.webAccess!==false} onChange={e=>onUpdatePrefs(p=>({...p,webAccess:e.target.checked,webSearch:e.target.checked?p.webSearch:false}))}/></label>
      </section>
    </div>
  );
}
