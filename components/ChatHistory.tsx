import {useInterfaceLanguage} from "./InterfaceLanguage";
import { Archive, ArchiveRestore, ArrowLeftRight, MessageSquare, Pencil, Pin, Trash2 } from "lucide-react";
import type { Chat } from "../types/nexus";

type HistoryProps = {
  area?:"chat"|"work";
  onMoveChat?:(chat:Chat)=>void;
  searching: boolean;
  archiveView: boolean;
  onToggleArchiveView: () => void;
  visibleChats: Chat[];
  activeId: string;
  onSelectChat: (id: string) => void;
  onRenameChat: (chat: Chat) => void;
  onToggleChatFlag: (id: string, key: "pinned" | "archived") => void;
  onDeleteChat: (id: string) => void;
};

export function ChatHistory({
  area="chat",onMoveChat,searching, archiveView, onToggleArchiveView, visibleChats, activeId,
  onSelectChat, onRenameChat, onToggleChatFlag, onDeleteChat,
}: HistoryProps) {
 const {t}=useInterfaceLanguage();
  return (
    <>
      <div className="chat-list-heading">
        <span>{archiveView ? t("ARŞİV") : t(area==="work"?"SON ÇALIŞMALAR":"SON SOHBETLER")}</span>
        <button type="button" onClick={onToggleArchiveView}>
          {archiveView ? <ArchiveRestore size={14} /> : <Archive size={14} />}{" "}
          {archiveView ? t(area==="work"?"Çalışmalar":"Sohbetler") : t("Arşiv")}
        </button>
      </div>

      {searching && <div className="sidebar-search-summary" role="status">{visibleChats.length} {t("sohbet bulundu ·")} {archiveView ? t("Arşiv") : t("Sohbetler")}</div>}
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
              <span title={chat.title}>{chat.title}</span>
              {chat.pinned && <Pin size={12} className="pin-indicator" />}
            </button>
            <div className="chat-actions">
              {onMoveChat&&<button type="button" title={t(area==="chat"?"Çalışmaya taşı":"Sohbete taşı")} aria-label={t(area==="chat"?"Çalışmaya taşı":"Sohbete taşı")} onClick={()=>onMoveChat(chat)}><ArrowLeftRight size={13}/></button>}
              <button
                type="button"
                title={t("Yeniden adlandır")}
                onClick={() => onRenameChat(chat)}
              >
                <Pencil size={13} />
              </button>
              <button
                type="button"
                title={chat.pinned ? t("Sabitlemeyi kaldır") : t("Sabitle")}
                onClick={() => onToggleChatFlag(chat.id, "pinned")}
              >
                <Pin size={13} />
              </button>
              <button
                type="button"
                title={chat.archived ? t("Arşivden çıkar") : t("Arşivle")}
                onClick={() => onToggleChatFlag(chat.id, "archived")}
              >
                <Archive size={13} />
              </button>
              <button
                type="button"
                title={t("Sil")}
                onClick={() => onDeleteChat(chat.id)}
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        ))}
        {!visibleChats.length && (
          <div className="empty-history">
            {searching ? t("Eşleşen sohbet bulunamadı.") : archiveView ? t("Arşivlenmiş sohbet yok.") : t(area==="work"?"Henüz çalışma yok.":"Henüz sohbet yok.")}
          </div>
        )}
      </div>
    </>
  );
}
