const profiles = {
  fast: { maxTokens: 1024, instruction: "\nKısa ve doğrudan yanıt ver.", routingHint: "" },
  balanced: { maxTokens: 4096, instruction: "", routingHint: "" },
  deep: {
    maxTokens: 4096,
    instruction: "\nVarsayımları ve belirsizlikleri açıkla. Sonucu uygun örnekler veya hesaplarla destekle.",
    routingHint: " analiz",
  },
};

export function thinkingProfile(mode: unknown) {
  if (mode === "fast" || mode === "deep") return profiles[mode];
  return profiles.balanced;
}

export function canRetryFreeModel(status: number) {
  // Free-model rate limits can be shared across the entire provider account.
  // Do not spend another request on a 429; let the user retry after the cooldown.
  return [408, 500, 502, 503, 504].includes(status);
}

export function retryAfterSeconds(value: unknown): string | undefined {
  if (typeof value !== "string" || !/^\d{1,6}$/.test(value)) return undefined;
  const n = Number(value);
  return n >= 1 && n <= 3600 ? String(n) : undefined;
}

/** Explicit creation requests, not questions about games or applications. */
export function codeImplementationRequest(query:string){
 const normalized=query.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");
 if(/\b(?:kod\w*|code|python|typescript|javascript|html|css|debug|programla\w*|yazilim\w*|algoritma\w*)\b/u.test(normalized))return true;
 const artifact=/\b(?:oyun\w*|game|uygulama\w*|app|web sitesi|website)\b/u.test(normalized);
 const creation=/\b(?:yap|yapar misin|yaz|yazar misin|olustur\w*|gelistir\w*|kodla\w*|uret\w*|make|create|build|implement|write)\b/u.test(normalized);
 return artifact&&creation;
}
/** Preserve the user's requested artifact, prioritize a complete runnable implementation.
 * No separate call and no increase to any financial reservation or entitlement. */
export function codeCompletionInstruction(query:string,live=false){
 return !live&&codeImplementationRequest(query)
  ?"\nKod üretimi istendiyse uzun planlama ve tekrarlı açıklama yerine doğrudan uygulanabilir, tamamlanmış kodu önceliklendir. Kullanıcının zorunlu gereksinimlerini koru; çıktı bütçesine sığmayan isteğe bağlı efektleri sadeleştir. Tek dosya istendiyse açılış ve kapanış etiketleri, işlevler ve kod bloğu eksiksiz olsun. Kapsam sığmadıysa tamamlanan ve kalan kısımları dürüstçe belirt; çalıştırmadığın kodu test edilmiş gibi sunma."
  :"";
}
export function completionTokenLimit(mode:unknown,style:unknown,web:boolean,query="",live=false){
 const profile=thinkingProfile(mode);
 // Code must remain complete even when the user prefers concise prose.
 const normalized=query.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");
 if(!live&&(codeImplementationRequest(query)||/\b(?:devam et|continue|kaldigin yerden)\b/u.test(normalized)))return 16384;
 if(query.trim()&&!live&&mode==="deep")return 16384;
 if(query.trim()&&!live&&mode!=="fast"&&style!=="concise")return 8192;
 return web?Math.max(2048,profile.maxTokens):mode!=="deep"&&style==="concise"?Math.min(profile.maxTokens,512):profile.maxTokens;
}
/** Use verified model capacity only for non-Live, explicitly long-form work.
 * Ordinary conversation retains its existing economical profile. */
export function prefersModelOutputCapacity(mode:unknown,style:unknown,query:string,live=false){
 if(live||!query.trim())return false;
 if(completionTokenLimit(mode,style,false,query,live)>=16384)return true;
 const normalized=query.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");
 return /\b(?:ayrintili|detayli|eksiksiz|tamamini|tamami|uzun yanit|uzun cevap|full response|complete answer|in detail|detailed|do not truncate|cikti sinirini kaldir)\b/u.test(normalized);
}
export function providerRateScope(payload:unknown):"account"|"model"|"unknown"{
 const metadata=(payload as {error?:{metadata?:{limit_source?:unknown}}}|null)?.error?.metadata;
 const source=metadata?.limit_source;
 if(typeof source!=="string")return "unknown";
 if(source.startsWith("openrouter_free_tier")||source==="openrouter_key_limit"||source==="openrouter_credits")return "account";
 if(source==="upstream_provider_shared_pool"||source==="upstream_provider_model_limit")return "model";
 return "unknown";
}
export function completionNotice(reason:unknown){
 return reason==="length"?"Yanıt modelin çıktı sınırında kesildi. Devam etmesini isteyebilir veya daha kısa bir soru sorabilirsin.":reason==="content_filter"?"Yanıt sağlayıcı tarafından sınırlandırıldı.":reason==="error"?"Model yanıtı tamamlanamadı.":undefined;
}
