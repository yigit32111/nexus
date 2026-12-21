"use client";
import {useInterfaceLanguage,LanguageSwitch} from "./InterfaceLanguage";


import { Download, Menu, Moon, PanelRight, Search, Sun } from "lucide-react";
import type { Gem } from "../types/nexus";
import { ModelPicker, type ModelPickerProps } from "./ModelPicker";
import { renderGemIcon } from "./Sidebar";
import {NexusWordmark} from "./NexusBrand";

type TopBarProps = ModelPickerProps & {
  chatTitle: string;
  search: string;
  onSearchChange: (value:string)=>void;
  activeGem?: Gem;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  canvasOpen: boolean;
  showCanvas?: boolean;
  onToggleCanvas: () => void;
  onExportChat: () => void;
  onMenuToggle: () => void;
};

export function TopBar({
  chatTitle,
  search,onSearchChange,
  activeGem,
  theme,
  onToggleTheme,
  canvasOpen,
  showCanvas=true,
  onToggleCanvas,
  onExportChat,
  onMenuToggle,
  ...modelPicker
}: TopBarProps) {
 const {t}=useInterfaceLanguage();
  return (
    <header className="topbar">
      <button type="button" className="icon-button" onClick={onMenuToggle} aria-label={t("Menü")} title={t("Menü")}>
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

      <label className="topbar-search">
        <Search size={15}/>
        <input type="search" aria-label={t("Sohbetlerde ara (üst menü)")} placeholder={t("Başlık veya mesaj ara…")}
          value={search} onChange={e=>onSearchChange(e.target.value)}/>
      </label>
      <div className="topbar-right">
        <ModelPicker {...modelPicker}/>
        <LanguageSwitch/>

        {(showCanvas||canvasOpen)&&<button
          type="button"
          className={`icon-button ${canvasOpen ? "active-icon-btn" : ""}`}
          onClick={onToggleCanvas}
          aria-pressed={canvasOpen}
          aria-label={t("NEXUS Canvas çalışma alanı")} title={t("NEXUS Canvas çalışma alanı")}
        >
          <PanelRight size={17} />
        </button>}

        <button
          type="button"
          className="icon-button"
          onClick={onToggleTheme}
          aria-label={t("Temayı değiştir")} title={t("Temayı değiştir")}
        >
          {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
        </button>

        <button
          type="button"
          className="icon-button"
          onClick={onExportChat}
          aria-label={t("Sohbeti dışa aktar")} title={t("Sohbeti dışa aktar")}
        >
          <Download size={17} />
        </button>

      </div>
    </header>
  );
}
