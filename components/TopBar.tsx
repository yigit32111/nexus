"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {filterModelCatalog,sortModelCatalog,type ModelPickerFilter} from "../lib/core/model-picker";
import Image from "next/image";
import {
  Check,
  ChevronDown,
  Download,
  Eye,
  Lock,
  Menu,
  Moon,
  PanelRight,
  Search,
  RefreshCw,
  Sun,
  Star,
} from "lucide-react";
import { Gem, ModelInfo } from "../types/nexus";
import { renderGemIcon } from "./Sidebar";
import {NexusWordmark} from "./NexusBrand";
import {Nexus4bPickerEntry} from "./Nexus4bPickerEntry";

const brandFiles = new Map([
  ["anthropic", "claude-color.svg"], ["openai", "openai.svg"], ["google", "gemini-color.svg"],
  ["nvidia", "nvidia-color.svg"], ["baidu", "baidu-color.svg"], ["liquid", "liquid.svg"],
  ["qwen", "qwen-color.svg"], ["deepseek", "deepseek-color.svg"], ["meta-llama", "meta-color.svg"],
  ["mistralai", "mistral-color.svg"],
  // These two marks are the light-theme icons from particle.ai and recursive.com.
  ["particle-ai", "particle-ai.png"], ["recursive", "recursive.png"],
]);
const modelPrice = new Intl.NumberFormat("tr-TR", {maximumFractionDigits: 4});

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

type TopBarProps = {
  dropdownOpen: boolean;
  setDropdownOpen: React.Dispatch<React.SetStateAction<boolean>>;
  chatTitle: string;
  search: string;
  onSearchChange: (value:string)=>void;
  activeGem?: Gem;
  provider: string;
  selectedModelId: string;
  models: ModelInfo[];
  modelsError:string;
  onRefreshModels:()=>Promise<void>;
  hasPro: boolean;
  previewAccountId?: string;
  favoriteModelIds: string[];
  onToggleFavorite: (id: string) => void;
  onSelectModel: (modelId: string) => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  canvasOpen: boolean;
  onToggleCanvas: () => void;
  onExportChat: () => void;
  onMenuToggle: () => void;
};

export function TopBar({
  dropdownOpen,setDropdownOpen,
  chatTitle,
  search,onSearchChange,
  activeGem,
  provider,
  selectedModelId,
  models,
  modelsError,
  onRefreshModels,
  hasPro,
  previewAccountId,
  favoriteModelIds,
  onToggleFavorite,
  onSelectModel,
  theme,
  onToggleTheme,
  canvasOpen,
  onToggleCanvas,
  onExportChat,
  onMenuToggle,
}: TopBarProps) {
  const [filter, setFilter] = useState<ModelPickerFilter>("all");
  const [query, setQuery] = useState("");
  const [refreshing,setRefreshing]=useState(false);
  const popRef = useRef<HTMLDivElement>(null);
  const modelButtonRef = useRef<HTMLButtonElement>(null);

  function chooseModel(modelId: string) {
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
  const displayModelName = selectedModelId==="auto"?"NEXUS Auto":currentModel?.name || selectedModelId || `${provider} Varsayılan`;

  const favorites = useMemo(()=>new Set(favoriteModelIds),[favoriteModelIds]);
  const catalog = useMemo(()=>sortModelCatalog(models,favoriteModelIds),[models,favoriteModelIds]);
  const freeCount=catalog.filter(m=>m.free).length;
  const proCount=catalog.length-freeCount;
  const filteredModels = useMemo(()=>filterModelCatalog(catalog,favoriteModelIds,filter,query),[catalog,favoriteModelIds,filter,query]);

  return (
    <header className="topbar">
      <button type="button" className="icon-button" onClick={onMenuToggle} title="Menü">
        <Menu size={18} />
      </button>

      <NexusWordmark size={32}/>
      <div className="topbar-context">
        <span className="topbar-dot" />
        <span>{chatTitle || "NEXUS"}</span>
        {activeGem && (
          <span className="topbar-gem-pill">
            {renderGemIcon(activeGem.icon, 12)} {activeGem.name}
          </span>
        )}
      </div>

      <label className="topbar-search"><Search size={15}/><input aria-label="Sohbetlerde ara (üst menü)" placeholder="NEXUS’ta ara..." value={search} onChange={e=>onSearchChange(e.target.value)}/></label>
      <div className="topbar-right">
        {/* Searchable Model Switcher Popover */}
        <div
          className="model-switcher-wrap"
          ref={popRef}
          onKeyDown={(event) => {
            if (event.key !== "Escape" || !dropdownOpen) return;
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
            title="Model seç"
            aria-label={`Model seç: ${displayModelName}`}
            aria-expanded={dropdownOpen}
            aria-controls={dropdownOpen ? "nexus-model-picker" : undefined}
          >
            <ModelLogo id={selectedModelId || "auto"} />
            <span>{displayModelName}</span>
            <ChevronDown size={13} />
          </button>

          {dropdownOpen && (
            <div className="model-popover" id="nexus-model-picker" role="region" aria-label="Model kataloğu">
              <div className="model-popover-search">
                <Search size={14} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Model ara"
                  maxLength={200}
                  placeholder="Model ara (ör. gemini, qwen, llama)…"
                  autoFocus
                />
                <button type="button" className="icon-button" disabled={refreshing} title="Kataloğu yenile" aria-label="Kataloğu yenile" onClick={async()=>{setRefreshing(true);try{await onRefreshModels()}finally{setRefreshing(false)}}}><RefreshCw size={15}/></button>
              </div>

              {currentModel && <button type="button" className="model-option" aria-pressed={favorites.has(currentModel.id)} onClick={()=>onToggleFavorite(currentModel.id)}><Star size={15} fill={favorites.has(currentModel.id)?"currentColor":"none"}/><span>{favorites.has(currentModel.id)?"Seçili modeli favorilerden çıkar":"Seçili modeli favorile"}</span></button>}
              <div className="model-popover-filters">
                <button
                  type="button"
                  className={filter === "all" ? "active" : ""}
                  aria-pressed={filter === "all"}
                  onClick={() => setFilter("all")}
                >
                  Tümü ({catalog.length})
                </button>
                <button
                  type="button"
                  className={filter === "free" ? "active" : ""}
                  aria-pressed={filter === "free"}
                  onClick={() => setFilter("free")}
                >
                  Ücretsiz ({freeCount})
                </button>
                <button type="button" className={filter === "pro" ? "active" : ""} aria-pressed={filter === "pro"} onClick={() => setFilter("pro")}>
                  Pro ({proCount})
                </button>
                <button type="button" className={filter === "vision" ? "active" : ""} aria-pressed={filter === "vision"} onClick={() => setFilter("vision")}>
                  Görsel
                </button>
                <button type="button" className={filter==="favorites"?"active":""} aria-pressed={filter==="favorites"} onClick={()=>setFilter("favorites")}>Favoriler ({catalog.filter(m=>favorites.has(m.id)).length})</button>
              </div>

              {modelsError && <div role="status" className="model-popover-empty">{modelsError}</div>}
              <div className="model-popover-list">
                <div className="model-picker-count" role="status">{filteredModels.length} model</div>
                <button type="button" className={`model-option ${selectedModelId === "auto" ? "selected" : ""}`} aria-pressed={selectedModelId==="auto"} onClick={() => chooseModel("auto")}>
                  <ModelLogo id="auto" />
                  <div className="model-option-text"><b>NEXUS Auto</b><small>Bağlama ve zorluğa göre bir ücretsiz model seçer</small></div>
                  {selectedModelId === "auto" && <Check size={14} />}
                </button>

                {previewAccountId && filter==="all" && (!query.trim() || "nexus-4b rc5".includes(query.trim().toLowerCase())) && <Nexus4bPickerEntry key={previewAccountId}/>}

                {filteredModels.map((m) => {
                  const available = m.available !== false && (m.free || hasPro);
                  return (
                  <button
                    key={m.id}
                    type="button"
                    className={`model-option ${selectedModelId === m.id ? "selected" : ""}`}
                    disabled={!available}
                    aria-pressed={selectedModelId === m.id}
                    onClick={() => chooseModel(m.id)}
                  >
                    <ModelLogo id={m.id} />
                    <div className="model-option-text">
                      <b>{favorites.has(m.id)?"★ ":""}{m.name}</b>
                      <small>
                        {m.description && !m.contextLength
                          ? m.description
                          : m.contextLength ? `${Math.round(m.contextLength / 1000)}K bağlam` : m.id}
                        {m.free ? " · Ücretsiz" : hasPro && !available ? " · Şu anda kapalı" : ""}
                      </small>
                      {m.costPerMillion && <small>{modelPrice.format(m.costPerMillion.input)} $ giriş · {modelPrice.format(m.costPerMillion.output)} $ çıkış / 1M token</small>}
                    </div>
                    <div className="model-option-badges">
                      {!m.free && <span className="model-pro-label">{!available && <Lock size={11} />} Pro</span>}
                      {m.vision && (
                        <span title="Görsel analizi destekler">
                          <Eye size={13} />
                        </span>
                      )}
                      {selectedModelId === m.id && <Check size={14} />}
                    </div>
                  </button>
                  );
                })}

                {filteredModels.length === 0 && (
                  <div className="model-popover-empty">Eşleşen model bulunamadı.</div>
                )}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          className={`icon-button ${canvasOpen ? "active-icon-btn" : ""}`}
          onClick={onToggleCanvas}
          title="NEXUS Canvas çalışma alanı"
        >
          <PanelRight size={17} />
        </button>

        <button
          type="button"
          className="icon-button"
          onClick={onToggleTheme}
          title="Temayı değiştir"
        >
          {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
        </button>

        <button
          type="button"
          className="icon-button"
          onClick={onExportChat}
          title="Sohbeti dışa aktar"
        >
          <Download size={17} />
        </button>

      </div>
    </header>
  );
}
