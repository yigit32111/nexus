"use client";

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
  onToggleCanvas,
  onExportChat,
  onMenuToggle,
  ...modelPicker
}: TopBarProps) {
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
        <ModelPicker {...modelPicker}/>

        <button
          type="button"
          className={`icon-button ${canvasOpen ? "active-icon-btn" : ""}`}
          onClick={onToggleCanvas}
          aria-pressed={canvasOpen}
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
