import {memo,useEffect,useState} from "react";
import {useRowAction} from "../lib/chat/use-row-action";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import { Archive, ArchiveRestore, ArrowLeftRight, MessageSquare, Pencil, Pin, Trash2 } from "lucide-react";
import type { Chat } from "../types/nexus";
import type { HistoryRow } from "../lib/chat/history-search";

type HistoryProps = {
  area?:"chat"|"work";
  onMoveChat?:(chat:Chat)=>void;
  searching: boolean;
  archiveView: boolean;
  onToggleArchiveView: () => void;
  visibleChats: HistoryRow[];
  draftIds?: Pick<ReadonlySet<string>,"has">;
  activeId: string;
  onSelectChat: (id: string, messageId?: string) => void;
  onRenameChat: (chat: Chat) => void;
  onToggleChatFlag: (id: string, key: "pinned" | "archived") => void;
  onDeleteChat: (id: string) => void;
};

export function ChatHistory({
  area="chat",onMoveChat,searching, archiveView, onToggleArchiveView, visibleChats, draftIds, activeId,
  ...actions
}: HistoryProps) {
 const {t}=useInterfaceLanguage();
 const select=useRowAction(actions.onSelectChat);
 const rename=useRowAction(actions.onRenameChat);
 const move=useRowAction((chat:Chat)=>onMoveChat?.(chat));
 const toggle=useRowAction(actions.onToggleChatFlag);
 const remove=useRowAction(actions.onDeleteChat);
 const [onlyDrafts,setOnlyDrafts]=useState(false);
 const drafts=visibleChats.filter(row=>draftIds?.has(row.chat.id));
 const hasDrafts=drafts.length>0;
 useEffect(()=>{if(!hasDrafts)setOnlyDrafts(false)},[hasDrafts]);
 const filtered=onlyDrafts&&hasDrafts;
 const rows=filtered?drafts:visibleChats;
  return (
    <>
      <div className="chat-list-heading">
        <span>{archiveView ? t("ARŞİV") : t(area==="work"?"SON ÇALIŞMALAR":"SON SOHBETLER")}</span>
        <button type="button" onClick={onToggleArchiveView}>
          {archiveView ? <ArchiveRestore size={14} /> : <Archive size={14} />}{" "}
          {archiveView ? t(area==="work"?"Çalışmalar":"Sohbetler") : t("Arşiv")}
        </button>
      </div>

      {searching && <div className="sidebar-search-summary" role="status">{t("Arama sonuçları")} ({rows.length}) · {archiveView ? t("Arşiv") : t(area==="work"?"Çalışmalar":"Sohbetler")}</div>}
      {drafts.length>0&&<button type="button" className="history-draft-filter"
        aria-pressed={filtered} onClick={()=>setOnlyDrafts(!filtered)}>
        <Pencil size={13} aria-hidden="true"/> {t("Taslaklar")} ({drafts.length})
        <span>{filtered?t("Tümünü göster"):t("Filtrele")}</span>
      </button>}
      <div className="chat-list">
        {rows.map(({chat, hit}) => (
          <HistoryItem key={chat.id} chat={chat} hit={hit} area={area}
            active={chat.id===activeId} draft={Boolean(draftIds?.has(chat.id))}
            onSelectChat={select} onRenameChat={rename} onMoveChat={onMoveChat?move:undefined}
            onToggleChatFlag={toggle} onDeleteChat={remove}/>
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

type HistoryItemProps=HistoryRow & Pick<HistoryProps,
  "area"|"onMoveChat"|"onSelectChat"|"onRenameChat"|"onToggleChatFlag"|"onDeleteChat"
> & {active:boolean;draft:boolean};

const HistoryItem=memo(function HistoryItem({
  chat,hit,area,active,draft,onSelectChat,onMoveChat,onRenameChat,onToggleChatFlag,onDeleteChat,
}:HistoryItemProps){
  const {t}=useInterfaceLanguage();
  return (
    <div
      className={`chat-list-item ${active ? "active" : ""}${hit ? " has-hit" : ""}`}
    >
      <button
        type="button"
        className="chat-select"
        aria-current={active ? "true" : undefined}
        onClick={() => onSelectChat(chat.id, hit?.messageId)}
      >
        <MessageSquare size={15} />
        <span className="history-label">
          <span title={chat.title}>{chat.title}</span>
          {draft&&<small className="history-draft-label">{t("Taslak")}</small>}
          {hit && <small className="history-excerpt">{hit.before}<mark>{hit.match}</mark>{hit.after}</small>}
        </span>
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
  );
});
