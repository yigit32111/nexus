import { INTRO_MESSAGE, type Message } from "../../types/nexus.ts";

/** Split complete and still-streaming reasoning blocks in a single pass. */
export function extractThinkingTags(raw: string, explicitReasoning = "") {
  if (!raw.includes("<")) return { thinking: explicitReasoning.trim(), cleanContent: raw, isThinkingOpen: false };
  const thinking = [explicitReasoning.trim()];
  const visible: string[] = [];
  let depth = 0;
  let cursor = 0;
  for (const tag of raw.matchAll(/<(\/?)think>/gi)) {
    if (!tag[1]) {
      if (depth++ === 0) {
        visible.push(raw.slice(cursor, tag.index));
        cursor = tag.index + tag[0].length;
      }
    } else if (depth && --depth === 0) {
      thinking.push(raw.slice(cursor, tag.index).trim());
      cursor = tag.index + tag[0].length;
    }
  }
  if (depth) thinking.push(raw.slice(cursor).trim());
  else visible.push(raw.slice(cursor));
  return {
    thinking: thinking.filter(Boolean).join("\n\n"),
    cleanContent: cursor ? visible.join("").trim() : raw,
    isThinkingOpen: depth > 0,
  };
}

export function isIntroduction(message: Message, index: number) {
  return message.role === "assistant" &&
    (message.id === "intro" || (index === 0 && message.content === INTRO_MESSAGE.content));
}

/** User text is literal, even when discussing the model's tag syntax. */
export function messageText(message: Message) {
  return message.role === "assistant" ? extractThinkingTags(message.content).cleanContent : message.content;
}

export function hasMessageText(text: string) {
  return /[^\s\u200B-\u200D\uFEFF]/u.test(text);
}

/** A reasoning-only stream has no user-facing answer. */
export function hasVisibleReply(content:string){
  return hasMessageText(extractThinkingTags(content).cleanContent);
}

export function hasAssistantReply(content:string){
  const {cleanContent,isThinkingOpen}=extractThinkingTags(content);
  return !isThinkingOpen&&hasMessageText(cleanContent);
}

export function isVisibleMessage(message: Message, index: number, streamingId: string | null) {
  if (message.role === "user") return true;
  if (isIntroduction(message, index)) return false;
  // A status-only SQL checkpoint intentionally leaves a blank pending
  // placeholder untouched. The status pill still explains what happened.
  if(message.serverTurnId===message.id&&!message.pendingTurn&&
     (message.completionStatus==="stopped"||message.completionStatus==="interrupted"))return true;
  return Boolean(message.id === streamingId || message.imageUrl || message.imageAssetId ||
    message.ragSources?.length || message.webSources?.length || hasMessageText(messageText(message)));
}
