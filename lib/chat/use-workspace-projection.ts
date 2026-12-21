"use client";
import {useDeferredValue,useMemo} from "react";
import type {HistoryTextCache} from "./history-search";
import type {Chat} from "../../types/nexus";
import type {ConversationArea} from "./conversation-area";
import {indexChatPreviews,projectChatImages,selectVisibleChats,type ChatImagePreview} from "./workspace-projection";

export function useChatDisplay(activeChat:Chat|null,imagePreviews:readonly ChatImagePreview[],userId:string,imageHistoryAccountId:string){
  const activeChatId=activeChat?.id;
  const previewByMessage=useMemo(()=>indexChatPreviews(imagePreviews,userId,activeChatId),[imagePreviews,userId,activeChatId]);
  return useMemo(()=>projectChatImages(activeChat,previewByMessage,userId,imageHistoryAccountId),[activeChat,previewByMessage,userId,imageHistoryAccountId]);
}

export function useVisibleChats(chats:readonly Chat[],area:ConversationArea,archiveView:boolean,search:string,projectFilter:string){
  const deferred=useDeferredValue(search);
  const searching=Boolean(search.trim());
  // Immutable message snapshots can share normalized text across keystrokes.
  // Clearing search drops the cache. Scope changes are never deferred.
  const cache=useMemo<HistoryTextCache|undefined>(()=>searching?new WeakMap():undefined,[searching]);
  const query=searching?deferred:"";
  return useMemo(()=>selectVisibleChats(chats,area,archiveView,query,projectFilter,cache),[chats,area,archiveView,query,projectFilter,cache]);
}
