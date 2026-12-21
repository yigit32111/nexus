import type { Chat, Message } from "../../types/nexus";
import { isIntroduction, messageText } from "./message-content.ts";

type SearchText = { original: string; folded: string };
export type HistoryTextCache = WeakMap<Message, SearchText>;
export type HistoryHit = { messageId: string; before: string; match: string; after: string };
export type HistoryRow = { chat: Chat; hit?: HistoryHit };

// Normalize before taking offsets so a decomposed accent or newline doesn't
// shift the highlighted text. Fold İ before lowercasing to avoid an extra dot.
export function searchText(text: string): SearchText {
  const original = text.normalize("NFC").replace(/i\u0307/g, "i").replace(/\s+/gu, " ").trim();
  return { original, folded: original.replace(/[İı]/g, "i").toLowerCase() };
}

function excerpt(messageId: string, text: string, index: number, length: number): HistoryHit {
  // A long pasted query must not put the whole message in the sidebar.
  let start = Math.max(0, index - 12);
  let end = index + Math.min(length, 48);
  let stop = length > 48 ? end : Math.min(text.length, end + 42);
  if (start && /[\uDC00-\uDFFF]/.test(text[start])) start--;
  if (/[\uD800-\uDBFF]/.test(text[end - 1])) end++;
  if (/[\uD800-\uDBFF]/.test(text[stop - 1])) stop++;
  return {
    messageId,
    before: (start ? "…" : "") + text.slice(start, index),
    match: text.slice(index, end),
    after: text.slice(end, stop) + (stop < text.length ? "…" : ""),
  };
}

export function latestMessageHit(chat: Chat, needle: string, cache?: HistoryTextCache): HistoryHit | undefined {
  for (let i = chat.messages.length - 1; i >= 0; i--) {
    const message = chat.messages[i];
    if (isIntroduction(message, i)) continue;
    let text = cache?.get(message);
    if (!text) {
      text = searchText(messageText(message));
      cache?.set(message, text);
    }
    const index = text.folded.indexOf(needle);
    if (index !== -1) return excerpt(message.id, text.original, index, needle.length);
  }
}
