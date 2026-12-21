import {extractThinkingTags} from "../chat/message-content.ts";

export const VOICE_LANGUAGES = { "tr-TR": "Türkçe", "en-US": "İngilizce", "de-DE": "Almanca" } as const;
export type VoiceLanguage = keyof typeof VOICE_LANGUAGES;

export function speechLanguage(value: unknown): VoiceLanguage | undefined {
  return typeof value === "string" && Object.hasOwn(VOICE_LANGUAGES, value) ? value as VoiceLanguage : undefined;
}

export function speechError(code: string) {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
    case "NotAllowedError": return "Mikrofon veya konuşma tanıma izni verilmedi. Bu site için tarayıcı izinlerini ve cihaz ayarlarını kontrol et.";
    case "audio-capture": return "Mikrofona erişilemedi. Bağlı mikrofonu ve cihaz izinlerini kontrol et.";
    case "network": return "Tarayıcının konuşma tanıma servisine ulaşılamadı. Bağlantını kontrol edip tekrar dene.";
    case "no-speech": return "Ses algılanmadı. Mikrofonu açıp tekrar konuş.";
    case "language-not-supported": return "Cihaz bu konuşma dilini desteklemiyor.";
    default: return "Konuşma tanıma başlatılamadı. Tekrar dene veya klavyenin diktesini kullan.";
  }
}

export function speechText(results: ArrayLike<{isFinal?: boolean; 0?: {transcript?: string}}>, finalOnly = false) {
  return Array.from(results, result => finalOnly && result.isFinal !== true ? "" : result[0]?.transcript?.trim() || "")
    .filter(Boolean).join(" ");
}
export function voiceReply(text: string) {
  const {cleanContent} = extractThinkingTags(text);
  const spoken = cleanContent.replace(/```[\s\S]*?(?:```|$)/g, " ")
    .replace(/!?\[([^\]\n]+)\]\(https?:\/\/[^\s)]+\)/g, "$1")
    .replace(/^[ \t]{0,3}(?:#{1,6}|>)[ \t]+/gm, "")
    .replace(/(\*\*|__)(\S[^\n]*?)\1/g, "$2")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/\s+/g, " ").trim();
  // A code-only reply can still be read on screen. Never fall back to raw reasoning.
  return { spoken, caption: spoken || cleanContent };
}

export function spokenReply(text: string) {
  return voiceReply(text).spoken;
}

export const VOICE_FINAL_PAUSE_MS=1000;
export const VOICE_START_TIMEOUT_MS=12000;
export const VOICE_LISTEN_TIMEOUT_MS=45000;
export const VOICE_FINISH_TIMEOUT_MS=5000;
/** A quiet final-only snapshot can end automatically. Interim speech is never sent. */
export function speechCanAutoFinish(results:ArrayLike<{isFinal?:boolean;0?:{transcript?:string}}>){
 const items=Array.from(results);
 return Boolean(speechText(items,true))&&!items.some(item=>item.isFinal!==true&&Boolean(item[0]?.transcript?.trim()));
}
