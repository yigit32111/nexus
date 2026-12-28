import type {Chat} from "../../types/nexus";
import {conversationArea,type ConversationArea} from "./conversation-area.ts";
import { latestMessageHit, searchText, type HistoryRow, type HistoryTextCache } from "./history-search.ts";
import {imageAssetUrl} from "../providers/image-assets.ts";

export type ChatImagePreview={accountId:string;chatId:string;messageId:string;url:string};

// Keep first-match precedence, never borrow previews across accounts or chats.
export function indexChatPreviews(imagePreviews:readonly ChatImagePreview[],userId:string,activeChatId:string|undefined){
    const index=new Map<string,ChatImagePreview>();
    for(const preview of imagePreviews){
      if(preview.accountId===userId&&preview.chatId===activeChatId&&!index.has(preview.messageId))index.set(preview.messageId,preview);
    }
    return index;
}

export function projectChatImages(activeChat:Chat|null,previewByMessage:ReadonlyMap<string,ChatImagePreview>,userId:string,imageHistoryAccountId:string){
    if(!activeChat)return null;
    if(!previewByMessage.size&&(!userId||imageHistoryAccountId!==userId))return activeChat;
    // Text-only streams keep the original snapshot. Copy once on the first change.
    let messages:Chat["messages"]|undefined;
    function project(m:Chat["messages"][number]){
      const preview=previewByMessage.get(m.id);
      const assetUrl=userId&&imageHistoryAccountId===userId&&m.role==="assistant"?imageAssetUrl(m.imageAssetId):undefined;
      const url=preview?.url??assetUrl;
      if(!url||url===m.imageUrl)return m;
      return preview?{...m,imageUrl:preview.url}:{...m,imageUrl:assetUrl};
    }
    for(let i=0;i<activeChat.messages.length;i++){
      const message=activeChat.messages[i];
      if(!previewByMessage.size&&!message.imageAssetId)continue;
      const projected=project(message);
      if(projected===message)continue;
      messages??=activeChat.messages.slice();
      messages[i]=projected;
    }
    return messages?{...activeChat,messages}:activeChat;
}

export function selectVisibleChats(
  chats: readonly Chat[], area: ConversationArea, archiveView: boolean,
  search: string, projectFilter: string, cache?: HistoryTextCache,
): HistoryRow[] {
  const needle = searchText(search).folded;
  const rows: HistoryRow[] = [];
  for (const chat of chats) {
    if (conversationArea(chat) !== area || Boolean(chat.archived) !== archiveView ||
      (projectFilter && chat.projectId !== projectFilter)) continue;
    if (!needle || searchText(chat.title).folded.includes(needle)) {
      rows.push({ chat });
      continue;
    }
    const hit = latestMessageHit(chat, needle, cache);
    if (hit) rows.push({ chat, hit });
  }
  return rows.sort(({chat: a}, {chat: b}) =>
    Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.updatedAt - a.updatedAt);
}
