"use client";
import {useInterfaceLanguage} from "./InterfaceLanguage";


import { ChatHistory } from "./ChatHistory";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { NexusLogo } from "./NexusBrand";
import type {WorkspaceArea} from "../lib/workspace/student-workspace";

import {
  Brain,
  Cloud,
  ChevronUp,
  LayoutDashboard,
  PanelsTopLeft,
  Wallet,
  Code2,
  GraduationCap,
  HelpCircle,
  ChevronDown,
  ShieldCheck,
  ArrowRight,
  LogOut,
  PanelLeftClose,
  Pencil,
  PenTool,
  Plus,
  Search,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { Chat, Gem } from "../types/nexus";
import type { HistoryRow } from "../lib/chat/history-search";

import {workspaceTools,type WorkspaceTool} from "./WorkspaceToolCatalog";
type SidebarProps = {
  selectedTool?:WorkspaceTool;
  onTool?:(id:WorkspaceTool)=>void;
  area?:WorkspaceArea;
  mobileMenu: boolean;
  isAdmin:boolean;
  onCloseMobile: () => void;
  onCollapseSidebar: () => void;
  onCreateChat: (gemId?: string) => void;
  search: string;
  onSearchChange: (val: string) => void;
  archiveView: boolean;
  onToggleArchiveView: () => void;
  visibleChats: HistoryRow[];
  draftIds?: Pick<ReadonlySet<string>,"has">;
  activeId: string;
  onSelectChat: (id: string, messageId?: string) => void;
  onRenameChat: (chat: Chat) => void;
  onMoveChat: (chat: Chat) => void;
  onToggleChatFlag: (id: string, key: "pinned" | "archived") => void;
  onDeleteChat: (id: string) => void;
  gems: Gem[];
  activeGemId?: string;
  onOpenGemModal: (gem?: Gem) => void;
  syncStatus: string;
  approvedMemoryCount: number;
  onOpenSettings: (tab: "general" | "gems" | "memory" | "account" | "system") => void;
  email: string;
  accountPlan: "free" | "pro" | null;
  onLogout: () => void;
};

export function renderGemIcon(icon: Gem["icon"], size = 14) {
  switch (icon) {
    case "code":
      return <Code2 size={size} />;
    case "search":
      return <Search size={size} />;
    case "pen":
      return <PenTool size={size} />;
    case "graduation":
      return <GraduationCap size={size} />;
    default:
      return <Sparkles size={size} />;
  }
}

export function Sidebar({
  area="chat",selectedTool,onTool,
  mobileMenu,
  isAdmin,
  onCloseMobile,
  onCollapseSidebar,
  onCreateChat,
  search,
  onSearchChange,
  archiveView,
  onToggleArchiveView,
  visibleChats, draftIds,
  activeId,
  onSelectChat,
  onRenameChat,
  onMoveChat,
  onToggleChatFlag,
  onDeleteChat,
  gems,
  activeGemId,
  onOpenGemModal,
  syncStatus,
  approvedMemoryCount,
  onOpenSettings,
  email,
  accountPlan,
  onLogout,
}: SidebarProps) {
 const {t}=useInterfaceLanguage();
  const drawer = useRef<HTMLElement>(null);
  const [showGems, setShowGems] = useState(Boolean(activeGemId));
  useEffect(() => {
    if (!mobileMenu) return;
    const previous = document.activeElement;
    const panel = drawer.current;
    panel?.querySelector<HTMLButtonElement>(".sidebar-close")?.focus();
    return () => {
      // Selecting a search result deliberately transfers focus to the message.
      if (previous instanceof HTMLElement && (document.activeElement === document.body || panel?.contains(document.activeElement))) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [mobileMenu]);

  const [accountOpen, setAccountOpen] = useState(false);
  useEffect(() => {
    if (!mobileMenu || accountOpen) return;
    // Touch buttons on WebKit do not always retain focus inside the drawer.
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
      if (document.querySelector("dialog[open], [role=dialog][aria-modal=true]")) return;
      onCloseMobile();
    }
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [mobileMenu, accountOpen, onCloseMobile]);
  const accountRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const searching = search.trim().length > 0;
  function clearSearch() {
    onSearchChange("");
    searchRef.current?.focus();
  }
  useEffect(() => {
    if (!accountOpen) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !accountRef.current?.contains(event.target)) setAccountOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") { setAccountOpen(false); triggerRef.current?.focus(); }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [accountOpen]);
  return (
    <>
      {mobileMenu && (
        <button
          type="button"
          className="mobile-scrim"
          onClick={() => { setAccountOpen(false); onCloseMobile(); }}
          aria-label={t("Menüyü kapat")}
        />
      )}
      <aside ref={drawer} aria-label={t("Sohbet menüsü")}
        className={`sidebar ${mobileMenu ? "mobile-open" : ""}`}>
        <div className="sidebar-brand">
          <div className="brand-symbol">
            <NexusLogo size={34} decorative />
          </div>
          <div className="brand-word">
            <b>NEXUS</b>
            <span>AI WORKSPACE</span>
          </div>
          <button
            type="button"
            className="icon-button sidebar-close"
            title={t("Paneli kapat")}
            onClick={() => { setAccountOpen(false); if (mobileMenu) onCloseMobile(); else onCollapseSidebar(); }}
          >
            <PanelLeftClose size={17} />
          </button>
        </div>

        <button type="button" className="new-chat-button" onClick={() => onCreateChat()}>
          <Plus size={18} />
          {t(area==="work"?"Yeni çalışma":"Yeni sohbet")} <kbd>⌘ K</kbd>
        </button>

        <div className="sidebar-scroll">
          {area==="work"?<details className="work-tool-list">
            <summary className="sidebar-workspace"><PanelsTopLeft size={18}/><span>{t("Çalışma araçları")}</span></summary>
            <nav aria-label={t("Çalışma araçları")}>{workspaceTools.map(({id,label,description,icon:Icon})=>
              <button type="button" className="sidebar-workspace" key={id} title={t(description)} aria-pressed={selectedTool===id}
                onClick={()=>{setAccountOpen(false);onTool?.(id);onCloseMobile();}}>
                <Icon size={16}/><span>{t(label)}</span>
              </button>)}</nav>
          </details>:<Link href="/workspace" prefetch={false} className="sidebar-workspace" onClick={() => {setAccountOpen(false); onCloseMobile();}}>
            <PanelsTopLeft size={18} /> <span>{t("Çalışma moduna geç")}</span>
          </Link>}

          <Link href="/help" prefetch={false} className="sidebar-workspace" onClick={() => {setAccountOpen(false); onCloseMobile();}}>
            <HelpCircle size={18} /> <span>{t("Yardım merkezi")}</span>
          </Link>

          {isAdmin&&<Link href="/admin" className="sidebar-workspace" onClick={onCloseMobile}><ShieldCheck size={18}/><span>{t("Yönetici")}</span></Link>}
          <button type="button" className="sidebar-workspace" onClick={()=>{onOpenSettings("general");onCloseMobile();}}><Settings size={18}/> {t("Ayarlar")}</button>
          <div className="sidebar-search">
            <Search size={15} />
            <input
              ref={searchRef}
              type="search"
              aria-label={t("Sohbetlerde ara")}
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && search && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.stopPropagation();
                  clearSearch();
                }
              }}
              placeholder={t("Başlık veya mesaj ara…")}
            />
            {search && (
              <button type="button" className="sidebar-search-clear" aria-label={t("Aramayı temizle")} title={t("Aramayı temizle")} onClick={clearSearch}>
                <X size={15} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="chat-list-heading">
            <button type="button" className="gem-disclosure" aria-expanded={showGems}
              aria-controls="nexus-gems" onClick={() => setShowGems(open => !open)}>
              <ChevronDown size={14}/> {t("Asistanlar")} ({gems.length})
            </button>
            <button type="button" onClick={() => onOpenGemModal()} title={t("Yeni Gem oluştur")}>
              <Plus size={13} /> {t("Yeni")}
            </button>
          </div>
          <div id="nexus-gems" className="gem-list" hidden={!showGems}>
            {gems.map((gem) => (
              <div
                key={gem.id}
                className={`gem-item ${activeGemId === gem.id ? "active" : ""}`}
              >
                <button
                  type="button"
                  className="gem-select"
                  onClick={() => onCreateChat(gem.id)}
                  title={gem.description}
                >
                  <span className="gem-badge">{renderGemIcon(gem.icon, 13)}</span>
                  <span>{gem.name}</span>
                </button>
                {!gem.builtIn && (
                  <button
                    type="button"
                    className="gem-edit-btn"
                    onClick={() => onOpenGemModal(gem)}
                    title={t("Gem'i düzenle")}
                  >
                    <Pencil size={12} />
                  </button>
                )}
              </div>
            ))}
          </div>

          <ChatHistory
            key={area+String(archiveView)}
            draftIds={draftIds}
            area={area}
            onMoveChat={onMoveChat}
            searching={searching}
            archiveView={archiveView}
            onToggleArchiveView={onToggleArchiveView}
            visibleChats={visibleChats}
            activeId={activeId}
            onSelectChat={onSelectChat}
            onRenameChat={onRenameChat}
            onToggleChatFlag={onToggleChatFlag}
            onDeleteChat={onDeleteChat}
          />
        </div>
        <div className="sidebar-bottom">
          {accountPlan==="free"&&<section className="sidebar-pro"><NexusLogo size={34} decorative/><strong>NEXUS <span>Pro</span></strong><p>{t("Seçili ücretli modellere erişim ve aylık kullanım hakkı.")}</p><Link href="/plans">{t("Planları görüntüle")} <ArrowRight size={15}/></Link></section>}
          <div className="sync-line">
            <span
              className={`sync-dot ${syncStatus.toLowerCase().includes("hata") ? "warning" : ""}`}
            />
            <span>{t(syncStatus)}</span>
            <Cloud size={13} />
          </div>
          <button
            type="button"
            className="nav-button"
            onClick={() => onOpenSettings("memory")}
          >
            <Brain size={16} />
            {t("Hafızam")} <span>{approvedMemoryCount}</span>
          </button>
          <div className="account-menu-wrap" ref={accountRef}>
            {accountOpen && (
              <nav id="nexus-account-menu" className="account-popover" aria-label={t("Hesap seçenekleri")}>
                <div className="account-popover-heading">
                  <span>{t("HESABIM")}</span>
                  <strong>{email || t("NEXUS Kullanıcısı")}</strong>
                  <small>{accountPlan === "pro" ? t("Pro üyelik") : accountPlan === "free" ? t("Free üyelik") : t("Üyelik doğrulanıyor")}</small>
                </div>
                <button type="button" onClick={() => {setAccountOpen(false); triggerRef.current?.focus(); onOpenSettings("general");}}>
                  <Settings size={18} /> {t("Ayarlar")}
                </button>
                <Link href="/dashboard" onClick={() => setAccountOpen(false)}><LayoutDashboard size={18} /> {t("Kontrol paneli")}</Link>
                <Link href="/dashboard?section=credits" onClick={() => setAccountOpen(false)}><Wallet size={18} /> {t("Krediler")}</Link>
                <Link href="/help" prefetch={false} onClick={() => {setAccountOpen(false); onCloseMobile();}}><HelpCircle size={18} /> {t("Yardım merkezi")}</Link>
                <div className="account-popover-divider" />
                <button type="button" className="account-signout" onClick={() => {setAccountOpen(false); onLogout();}}><LogOut size={18} /> {t("Çıkış yap")}</button>
              </nav>
            )}
            <button type="button" ref={triggerRef} className="user-panel account-trigger" aria-label={t("Hesap menüsü")} aria-expanded={accountOpen} aria-controls={accountOpen ? "nexus-account-menu" : undefined} onClick={() => setAccountOpen(open => !open)}>
              <span className="user-avatar">{email.charAt(0).toUpperCase() || "N"}</span>
              <span className="user-meta">
                <b>{email.split("@")[0] || t("NEXUS Kullanıcısı")}</b>
                <span>{email}</span>
              </span>
              <ChevronUp size={17} className={accountOpen ? "account-chevron open" : "account-chevron"} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
