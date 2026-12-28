"use client";
import {useInterfaceLanguage} from "./InterfaceLanguage";


import { useEffect, useMemo, useRef, useState } from "react";
import {filterModelCatalog,sortModelCatalog,type ModelPickerFilter} from "../lib/core/model-picker";
import Image from "next/image";
import { Check, ChevronDown, Eye, Lock, RefreshCw, Search, Star, X } from "lucide-react";
import type { ModelInfo } from "../types/nexus";

const brandFiles = new Map([
  ["anthropic", "claude-color.svg"], ["openai", "openai.svg"], ["google", "gemini-color.svg"],
  ["nvidia", "nvidia-color.svg"], ["baidu", "baidu-color.svg"], ["liquid", "liquid.svg"],
  ["qwen", "qwen-color.svg"], ["deepseek", "deepseek-color.svg"], ["meta-llama", "meta-color.svg"],
  ["mistralai", "mistral-color.svg"],
  // These two marks are the light-theme icons from particle.ai and recursive.com.
  ["particle-ai", "particle-ai.png"], ["recursive", "recursive.png"],
]);

function ModelLogo({ id }: { id: string }) {
  const publisher = id.split("/")[0];
  const file = brandFiles.get(publisher);
  const logo = id === "auto" ? "/icon.svg" : file ? `/model-brands/${file}` : null;
  return (
    <span className="model-brand" aria-hidden="true">
      {logo ? <Image src={logo} alt="" width={16} height={16} unoptimized /> : publisher.slice(0,2).toUpperCase()}
    </span>
  );
}

export type ModelPickerProps = {
  onConnections?:()=>void;
  dropdownOpen: boolean;
  setDropdownOpen: React.Dispatch<React.SetStateAction<boolean>>;
  provider: string;
  selectedModelId: string;
  models: ModelInfo[];
  modelsError:string;
  onRefreshModels:()=>Promise<void>;
  hasPro: boolean;
  favoriteModelIds: string[];
  onToggleFavorite: (id: string) => void;
  onSelectModel: (modelId: string) => void;
};

export function ModelPicker({
  dropdownOpen, setDropdownOpen,onConnections,
  provider,
  selectedModelId,
  models,
  modelsError,
  onRefreshModels,
  hasPro,
  favoriteModelIds,
  onToggleFavorite,
  onSelectModel,
}: ModelPickerProps) {
 const {t,language}=useInterfaceLanguage();
 const priceFormat=new Intl.NumberFormat(language==="en"?"en-US":"tr-TR",{maximumFractionDigits:4});
  const [filter, setFilter] = useState<ModelPickerFilter>("all");
  const [publisher,setPublisher]=useState("");
  const [recent,setRecent]=useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [refreshing,setRefreshing]=useState(false);
  const popRef = useRef<HTMLDivElement>(null);
  const modelButtonRef = useRef<HTMLButtonElement>(null);

  function chooseModel(modelId: string) {
    setRecent(items=>[modelId,...items.filter(id=>id!==modelId)].slice(0,8));
    onSelectModel(modelId);
    setDropdownOpen(false);
    modelButtonRef.current?.focus();
  }

  useEffect(() => {
    function onClickOutside(e: PointerEvent) {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    if (dropdownOpen) {
      document.addEventListener("pointerdown", onClickOutside);
    }
    return () => document.removeEventListener("pointerdown", onClickOutside);
  }, [dropdownOpen,setDropdownOpen]);

  const currentModel = models.find((m) => m.id === selectedModelId);
  const displayModelName = selectedModelId==="auto"?"NEXUS Auto":currentModel?.name || selectedModelId || `${provider} ${t("Varsayılan model")}`;

  const favorites = useMemo(()=>new Set(favoriteModelIds),[favoriteModelIds]);
  const catalog = useMemo(()=>sortModelCatalog(models,favoriteModelIds),[models,favoriteModelIds]);
  const freeCount=catalog.filter(m=>m.free).length;
  const proCount=catalog.filter(m=>!m.free&&!m.personal).length;
  const brand=(m:ModelInfo)=>m.providerId??m.id.split("/")[0];
  const group=(m:ModelInfo)=>m.personal?2:m.free?0:1;
  const filteredModels = useMemo(()=>filterModelCatalog(catalog,favoriteModelIds,filter,query)
   .filter(m=>(!publisher||publisher===brand(m))&&(filter!=="recent"||recent.includes(m.id)))
   .sort((a,b)=>group(a)-group(b)),[catalog,favoriteModelIds,filter,query,publisher,recent]);

  return (
    <div
      className="model-switcher-wrap"
      ref={popRef}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !dropdownOpen || event.nativeEvent.isComposing) return;
        event.stopPropagation();
        setDropdownOpen(false);
        modelButtonRef.current?.focus();
      }}
    >
      <button
        ref={modelButtonRef}
        type="button"
        className="model-switcher-btn"
        onClick={() => setDropdownOpen((v) => !v)}
        title={t("Model seç")}
        aria-label={`${t("Model seç")}: ${displayModelName}`}
        aria-expanded={dropdownOpen}
        aria-controls={dropdownOpen ? "nexus-model-picker" : undefined}
      >
        <ModelLogo id={selectedModelId || "auto"} />
        <span>{displayModelName}</span>
        <ChevronDown size={13} />
      </button>

      {dropdownOpen && (
        <div className="model-popover" id="nexus-model-picker" role="region" aria-label={t("Model kataloğu")}>
          <div className="model-picker-header">
            <strong>{t("Model seç")}</strong>
            <button type="button" className="icon-button" aria-label={t("Model listesini kapat")} onClick={() => { setDropdownOpen(false); modelButtonRef.current?.focus(); }}><X size={18}/></button>
          </div>
          <div className="model-popover-search">
            <Search size={14} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={t("Model ara")}
              maxLength={200}
              placeholder={t("Model veya sağlayıcı ara…")}
              autoFocus
            />
            {query && <button type="button" className="icon-button" aria-label={t("Aramayı sıfırla")} onClick={() => { setQuery(""); popRef.current?.querySelector("input")?.focus(); }}><X size={16}/></button>}
            <button type="button" className="icon-button" disabled={refreshing} title={t("Kataloğu yenile")} aria-label={t("Kataloğu yenile")} onClick={async()=>{setRefreshing(true);try{await onRefreshModels()}finally{setRefreshing(false)}}}><RefreshCw size={15}/></button>
          </div>

          {currentModel && <button type="button" className="model-option model-favorite" aria-pressed={favorites.has(currentModel.id)} onClick={()=>onToggleFavorite(currentModel.id)}><Star size={15} fill={favorites.has(currentModel.id)?"currentColor":"none"}/><span>{favorites.has(currentModel.id)?t("Seçili modeli favorilerden çıkar"):t("Seçili modeli favorile")}</span></button>}
          <div className="model-popover-filters">
            <button
              type="button"
              className={filter === "all" ? "active" : ""}
              aria-pressed={filter === "all"}
              onClick={() => setFilter("all")}
            >
              {t("Tümü")} ({catalog.length})
            </button>
            <button
              type="button"
              className={filter === "free" ? "active" : ""}
              aria-pressed={filter === "free"}
              onClick={() => setFilter("free")}
            >
              {t("Ücretsiz")} ({freeCount})
            </button>
            <button type="button" className={filter === "pro" ? "active" : ""} aria-pressed={filter === "pro"} onClick={() => setFilter("pro")}>
              Pro ({proCount})
            </button>
            <button type="button" className={filter === "vision" ? "active" : ""} aria-pressed={filter === "vision"} onClick={() => setFilter("vision")}>
              {t("Görsel")}
            </button>
            <button type="button" className={filter==="favorites"?"active":""} aria-pressed={filter==="favorites"} onClick={()=>setFilter("favorites")}>{t("Favoriler")} ({catalog.filter(m=>favorites.has(m.id)).length})</button>
            <button type="button" aria-pressed={filter==="personal"} onClick={()=>setFilter("personal")}>{language==="en"?"My API":"Kişisel API"}</button>
            <button type="button" aria-pressed={filter==="recent"} onClick={()=>setFilter("recent")}>{language==="en"?"Recent":"Son kullanılan"}</button>
            <select aria-label={language==="en"?"Provider":"Sağlayıcı"} value={publisher} onChange={e=>setPublisher(e.target.value)}>
              <option value="">{language==="en"?"Providers":"Sağlayıcılar"}</option>
              {[...new Set(catalog.map(brand))].map(p=><option key={p}>{p}</option>)}
            </select>
            {onConnections&&<button type="button" onClick={onConnections}>+ API</button>}
          </div>

          {modelsError && <div role="status" className="model-popover-empty">{modelsError}</div>}
          <div className="model-popover-list" aria-busy={refreshing}>
            <div className="model-picker-count" role="status">{filteredModels.length} model</div>
            {(!publisher&&(filter==="all"||filter==="free"||filter==="recent"&&recent.includes("auto")))&&<>
            <div className="model-picker-count">NEXUS FREE</div>
            <button type="button" className={`model-option ${selectedModelId === "auto" ? "selected" : ""}`} aria-pressed={selectedModelId==="auto"} onClick={() => chooseModel("auto")}>
              <ModelLogo id="auto" />
              <div className="model-option-text"><b>NEXUS Auto</b><small>{t("Bağlama ve zorluğa göre bir ücretsiz model seçer")}</small></div>
              {selectedModelId === "auto" && <Check size={14} />}
            </button></>}

            {filteredModels.map((m,i) => {
              const available = m.available !== false && (m.personal || m.free || hasPro);
              return (
              <div key={m.id}>
              {(!i||group(filteredModels[i-1])!==group(m))&&(!m.free||publisher||filter!=="all"&&filter!=="free")&&<div className="model-picker-count">{m.personal?(language==="en"?"MY API MODELS":"KİŞİSEL API MODELLERİ"):m.free?"NEXUS FREE":"NEXUS PREMIUM"}</div>}
              <button
                type="button"
                className={`model-option ${selectedModelId === m.id ? "selected" : ""}`}
                disabled={!available}
                aria-pressed={selectedModelId === m.id}
                onClick={() => chooseModel(m.id)}
              >
                <ModelLogo id={m.providerId??m.id} />
                <div className="model-option-text">
                  <b>{favorites.has(m.id)?"★ ":""}{m.name}</b>
                  <small>
                    {m.description && !m.contextLength
                      ? m.description
                      : m.contextLength ? `${Math.round(m.contextLength / 1000)}K bağlam` : m.id}
                    {m.personal?(language==="en"?" · Personal API · text":" · Kişisel API · metin"):m.free ? t(" · Ücretsiz") : hasPro && !available ? t(" · Şu anda kapalı") : ""}
                  </small>
                  {m.personal&&!m.costPerMillion&&<small>{language==="en"?"Price unknown":"Fiyat bilinmiyor"}</small>}
                  {m.costPerMillion && <small>{priceFormat.format(m.costPerMillion.input)} $ giriş · {priceFormat.format(m.costPerMillion.output)} $ çıkış / 1M token</small>}
                </div>
                <div className="model-option-badges">
                  {m.personal?<span className="model-pro-label">API</span>:!m.free && <span className="model-pro-label">{!available && <Lock size={11} />} Pro</span>}
                  {m.vision && (
                    <span title={t("Görsel analizi destekler")}>
                      <Eye size={13} />
                    </span>
                  )}
                  {selectedModelId === m.id && <Check size={14} />}
                </div>
              </button></div>
              );
            })}

            {filteredModels.length === 0 && (
              <div className="model-popover-empty">{t("Eşleşen model bulunamadı.")}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
