"use client";

import { useEffect, useRef, useState } from "react";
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
  SlidersHorizontal,
  Sun,
} from "lucide-react";
import { Gem, ModelInfo } from "../types/nexus";
import { FEATURED_PRO_MODELS } from "../lib/core/plans";
import { renderGemIcon } from "./Sidebar";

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
      {logo ? <Image src={logo} alt="" width={16} height={16} unoptimized /> : publisher[0]?.toUpperCase()}
    </span>
  );
}

type TopBarProps = {
  chatTitle: string;
  activeGem?: Gem;
  provider: string;
  selectedModelId: string;
  models: ModelInfo[];
  hasPro: boolean;
  onSelectModel: (modelId: string) => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  canvasOpen: boolean;
  onToggleCanvas: () => void;
  onExportChat: () => void;
  onOpenSettings: () => void;
  onMenuToggle: () => void;
};

export function TopBar({
  chatTitle,
  activeGem,
  provider,
  selectedModelId,
  models,
  hasPro,
  onSelectModel,
  theme,
  onToggleTheme,
  canvasOpen,
  onToggleCanvas,
  onExportChat,
  onOpenSettings,
  onMenuToggle,
}: TopBarProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "free" | "pro" | "vision">("all");
  const [query, setQuery] = useState("");
  const popRef = useRef<HTMLDivElement>(null);
  const modelButtonRef = useRef<HTMLButtonElement>(null);

  function chooseModel(modelId: string) {
    onSelectModel(modelId);
    setDropdownOpen(false);
    modelButtonRef.current?.focus();
  }

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    if (dropdownOpen) {
      document.addEventListener("mousedown", onClickOutside);
    }
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [dropdownOpen]);

  const currentModel = models.find((m) => m.id === selectedModelId);
  const displayModelName = selectedModelId==="auto"?"NEXUS Auto":currentModel?.name || selectedModelId || `${provider} Varsayılan`;

  const availableIds = new Set(models.map(model => model.id));
  const featuredIds = new Set<string>(FEATURED_PRO_MODELS.map(model => model.id));
  const catalog: ModelInfo[] = [
    ...FEATURED_PRO_MODELS.map(model => ({ ...models.find(entry => entry.id === model.id), ...model, free: false })),
    ...models.filter(model => !featuredIds.has(model.id)).sort((a, b) =>
      Number(Boolean(b.free)) - Number(Boolean(a.free)) || a.name.localeCompare(b.name, "tr")),
  ];
  const filteredModels = catalog.filter((m) => {
    if (filter === "free" && !m.free) return false;
    if (filter === "pro" && m.free) return false;
    if (filter === "vision" && !m.vision) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <header className="topbar">
      <button type="button" className="icon-button" onClick={onMenuToggle} title="Menü">
        <Menu size={18} />
      </button>

      <div className="topbar-context">
        <span className="topbar-dot" />
        <span>{chatTitle || "NEXUS"}</span>
        {activeGem && (
          <span className="topbar-gem-pill">
            {renderGemIcon(activeGem.icon, 12)} {activeGem.name}
          </span>
        )}
      </div>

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
            <div className="model-popover" id="nexus-model-picker">
              <div className="model-popover-search">
                <Search size={14} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Model ara"
                  placeholder="Model ara (ör. gemini, qwen, llama)…"
                  autoFocus
                />
              </div>

              <div className="model-popover-filters">
                <button
                  type="button"
                  className={filter === "all" ? "active" : ""}
                  aria-pressed={filter === "all"}
                  onClick={() => setFilter("all")}
                >
                  Tümü
                </button>
                <button
                  type="button"
                  className={filter === "free" ? "active" : ""}
                  aria-pressed={filter === "free"}
                  onClick={() => setFilter("free")}
                >
                  Ücretsiz
                </button>
                <button type="button" className={filter === "pro" ? "active" : ""} aria-pressed={filter === "pro"} onClick={() => setFilter("pro")}>
                  Pro
                </button>
                <button type="button" className={filter === "vision" ? "active" : ""} aria-pressed={filter === "vision"} onClick={() => setFilter("vision")}>
                  Görsel
                </button>
              </div>

              <div className="model-popover-list">
                <button type="button" className={`model-option ${selectedModelId === "auto" ? "selected" : ""}`} onClick={() => chooseModel("auto")}>
                  <ModelLogo id="auto" />
                  <div className="model-option-text"><b>NEXUS Auto</b><small>Uygun ücretsiz modeli seçer</small></div>
                  {selectedModelId === "auto" && <Check size={14} />}
                </button>

                {filteredModels.map((m) => {
                  const available = availableIds.has(m.id) && (m.free || hasPro);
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
                      <b>{m.name}</b>
                      <small>
                        {m.description && featuredIds.has(m.id)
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

        <button
          type="button"
          className="icon-button"
          onClick={onOpenSettings}
          title="Ayarlar"
        >
          <SlidersHorizontal size={17} />
        </button>
      </div>
    </header>
  );
}
