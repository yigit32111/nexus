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
export function spokenReply(text: string) {
  return text.replace(/```[\s\S]*?(?:```|$)/g, " ")
    .replace(/!?\[([^\]\n]+)\]\(https?:\/\/[^\s)]+\)/g, "$1")
    .replace(/^[ \t]{0,3}(?:#{1,6}|>)[ \t]+/gm, "")
    .replace(/(\*\*|__)(\S[^\n]*?)\1/g, "$2")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/\s+/g, " ").trim();
}
