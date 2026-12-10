"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { NexusLogo } from "./NexusBrand";
import {WorkspaceToolMenu} from "./WorkspaceToolMenu";

import {
  Archive,
  ArchiveRestore,
  Brain,
  Cloud,
  ChevronUp,
  LayoutDashboard,
  PanelsTopLeft,
  Wallet,
  Code2,
  GraduationCap,
  HelpCircle,
  Home,
  Layers,
  ShieldCheck,
  ArrowRight,
  LogOut,
  MessageSquare,
  PanelLeftClose,
  Pencil,
  PenTool,
  Pin,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Chat, Gem } from "../types/nexus";

type SidebarProps = {
  mobileMenu: boolean;
  isAdmin:boolean;
  onCloseMobile: () => void;
  onCollapseSidebar: () => void;
  onCreateChat: (gemId?: string) => void;
  search: string;
  onSearchChange: (val: string) => void;
  archiveView: boolean;
  onToggleArchiveView: () => void;
  visibleChats: Chat[];
  activeId: string;
  onSelectChat: (id: string) => void;
  onRenameChat: (chat: Chat) => void;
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
  mobileMenu,
  isAdmin,
  onCloseMobile,
  onCollapseSidebar,
  onCreateChat,
  search,
  onSearchChange,
  archiveView,
  onToggleArchiveView,
  visibleChats,
  activeId,
  onSelectChat,
  onRenameChat,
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
  const [accountOpen, setAccountOpen] = useState(false);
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
          aria-label="Menüyü kapat"
        />
      )}
      <aside className={`sidebar ${mobileMenu ? "mobile-open" : ""}`}>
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
            title="Paneli kapat"
            onClick={() => { setAccountOpen(false); onCollapseSidebar(); }}
          >
            <PanelLeftClose size={17} />
          </button>
        </div>

        <button type="button" className="new-chat-button" onClick={() => onCreateChat()}>
          <Home size={17} />
          Yeni sohbet <kbd>⌘ K</kbd>
        </button>

        <Link href="/workspace" className="sidebar-workspace" onClick={() => {setAccountOpen(false); onCloseMobile();}}>
          <PanelsTopLeft size={18} /> <span>Çalışma alanı</span>
        </Link>

        <Link href="/help" className="sidebar-workspace" onClick={() => {setAccountOpen(false); onCloseMobile();}}>
          <HelpCircle size={18} /> <span>Yardım merkezi</span>
        </Link>

        <WorkspaceToolMenu className="sidebar-workspace" onLaunch={onCloseMobile}><Layers size={18}/> <span>Araçlar ve oluştur</span></WorkspaceToolMenu>
        {isAdmin&&<Link href="/admin" className="sidebar-workspace" onClick={onCloseMobile}><ShieldCheck size={18}/><span>Yönetici</span></Link>}
        <button type="button" className="sidebar-workspace" onClick={()=>{onOpenSettings("general");onCloseMobile();}}><Settings size={18}/> Ayarlar</button>
        <div className="sidebar-search">
          <Search size={15} />
          <input
            ref={searchRef}
            type="search"
            aria-label="Sohbetlerde ara"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && search && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.stopPropagation();
                clearSearch();
              }
            }}
            placeholder="Sohbetlerde ara…"
          />
          {search && (
            <button type="button" className="sidebar-search-clear" aria-label="Aramayı temizle" title="Aramayı temizle" onClick={clearSearch}>
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Gemini-inspired Gems (Custom AI Personas) */}
        <div className="chat-list-heading">
          <span>GEMS · ASİSTANLAR</span>
          <button type="button" onClick={() => onOpenGemModal()} title="Yeni Gem oluştur">
            <Plus size={13} /> Yeni
          </button>
        </div>
        <div className="gem-list">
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
                  title="Gem'i düzenle"
                >
                  <Pencil size={12} />
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="chat-list-heading">
          <span>{archiveView ? "ARŞİV" : "SON SOHBETLER"}</span>
          <button type="button" onClick={onToggleArchiveView}>
            {archiveView ? <ArchiveRestore size={14} /> : <Archive size={14} />}{" "}
            {archiveView ? "Sohbetler" : "Arşiv"}
          </button>
        </div>

        {searching && <div className="sidebar-search-summary" role="status">{visibleChats.length} sohbet bulundu · {archiveView ? "Arşiv" : "Sohbetler"}</div>}
        <div className="chat-list">
          {visibleChats.map((chat) => (
            <div
              className={`chat-list-item ${chat.id === activeId ? "active" : ""}`}
              key={chat.id}
            >
              <button
                type="button"
                className="chat-select"
                aria-current={chat.id === activeId ? "true" : undefined}
                onClick={() => onSelectChat(chat.id)}
              >
                <MessageSquare size={15} />
                <span>{chat.title}</span>
                {chat.pinned && <Pin size={12} className="pin-indicator" />}
              </button>
              <div className="chat-actions">
                <button
                  type="button"
                  title="Yeniden adlandır"
                  onClick={() => onRenameChat(chat)}
                >
                  <Pencil size={13} />
                </button>
                <button
                  type="button"
                  title={chat.pinned ? "Sabitlemeyi kaldır" : "Sabitle"}
                  onClick={() => onToggleChatFlag(chat.id, "pinned")}
                >
                  <Pin size={13} />
                </button>
                <button
                  type="button"
                  title={chat.archived ? "Arşivden çıkar" : "Arşivle"}
                  onClick={() => onToggleChatFlag(chat.id, "archived")}
                >
                  <Archive size={13} />
                </button>
                <button
                  type="button"
                  title="Sil"
                  onClick={() => onDeleteChat(chat.id)}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
          {!visibleChats.length && (
            <div className="empty-history">
              {searching ? "Eşleşen sohbet bulunamadı." : archiveView ? "Arşivlenmiş sohbet yok." : "Henüz sohbet yok."}
            </div>
          )}
        </div>

        <div className="sidebar-bottom">
          {accountPlan==="free"&&<section className="sidebar-pro"><NexusLogo size={34} decorative/><strong>NEXUS <span>Pro</span></strong><p>Seçili ücretli modellere erişim ve aylık kullanım hakkı.</p><Link href="/plans">Planları görüntüle <ArrowRight size={15}/></Link></section>}
          <div className="sync-line">
            <span
              className={`sync-dot ${syncStatus.toLowerCase().includes("hata") ? "warning" : ""}`}
            />
            <span>{syncStatus}</span>
            <Cloud size={13} />
          </div>
          <button
            type="button"
            className="nav-button"
            onClick={() => onOpenSettings("memory")}
          >
            <Brain size={16} />
            Hafızam <span>{approvedMemoryCount}</span>
          </button>
          <div className="account-menu-wrap" ref={accountRef}>
            {accountOpen && (
              <nav id="nexus-account-menu" className="account-popover" aria-label="Hesap seçenekleri">
                <div className="account-popover-heading">
                  <span>HESABIM</span>
                  <strong>{email || "NEXUS Kullanıcısı"}</strong>
                  <small>{accountPlan === "pro" ? "Pro üyelik" : accountPlan === "free" ? "Free üyelik" : "Üyelik doğrulanıyor"}</small>
                </div>
                <button type="button" onClick={() => {setAccountOpen(false); triggerRef.current?.focus(); onOpenSettings("general");}}>
                  <Settings size={18} /> Ayarlar
                </button>
                <Link href="/dashboard" onClick={() => setAccountOpen(false)}><LayoutDashboard size={18} /> Kontrol paneli</Link>
                <Link href="/dashboard?section=credits" onClick={() => setAccountOpen(false)}><Wallet size={18} /> Krediler</Link>
                <Link href="/help" onClick={() => {setAccountOpen(false); onCloseMobile();}}><HelpCircle size={18} /> Yardım merkezi</Link>
                <div className="account-popover-divider" />
                <button type="button" className="account-signout" onClick={() => {setAccountOpen(false); onLogout();}}><LogOut size={18} /> Çıkış yap</button>
              </nav>
            )}
            <button type="button" ref={triggerRef} className="user-panel account-trigger" aria-label="Hesap menüsü" aria-expanded={accountOpen} aria-controls={accountOpen ? "nexus-account-menu" : undefined} onClick={() => setAccountOpen(open => !open)}>
              <span className="user-avatar">{email.charAt(0).toUpperCase() || "N"}</span>
              <span className="user-meta">
                <b>{email.split("@")[0] || "NEXUS Kullanıcısı"}</b>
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