export const FEATURED_PRO_MODELS = [
  { id: "openai/gpt-6.2-astra", name: "GPT-6.2 Astra", description: "İleri analiz ve karmaşık görevler" },
  { id: "openai/gpt-6.2-sol", name: "GPT-6.2 Sol", description: "Kod, yazı ve günlük analiz" },
  { id: "openai/gpt-6-luna", name: "GPT-6 Luna", description: "Ekonomik günlük sohbet" },
  { id: "openai/gpt-oss-20b", name: "GPT OSS 20B", description: "Düşük maliyetli kısa işler" },
  { id: "anthropic/claude-fable-5.2", name: "Claude Fable 5.2", description: "Uzun ve karmaşık analizler" },
  { id: "anthropic/claude-haiku-5.5", name: "Claude Haiku 5.5", description: "Ekonomik hızlı yanıt ve özet" },
  { id: "anthropic/claude-sonnet-5.5", name: "Claude Sonnet 5.5", description: "Kod, yazı ve günlük analiz" },
  { id: "anthropic/claude-opus-5.5", name: "Claude Opus 5.5", description: "Karmaşık işler ve ayrıntılı analiz" },
  { id: "openai/gpt-5.6-luna", name: "GPT-5.6 Luna", description: "Hızlı genel amaçlı sohbet" },
] as const;

export const PRO_MODELS: readonly string[] = Object.freeze(FEATURED_PRO_MODELS.map(model => model.id));

export function isProChatModel(id: string) {
  return /^(?:openai\/(?:gpt-(?:[3-6](?:[.-][\da-z]+)*|chat-latest|oss-(?:20b|120b))|o[134](?:-[\da-z]+)*)|anthropic\/claude-(?:haiku|sonnet|opus|fable)-[3-5](?:[.-]\d+)*)$/u.test(id)
    && !/\b(?:audio|image|search|instruct|realtime|moderation)\b/u.test(id);
}
export const FREE_MODELS = Object.freeze({
 chat:"baidu/ernie-5.5-flash-preview:free",
 reasoning:"nvidia/nemotron-3-ultra-550b-a55b:free",
 code:"particle-ai/particle-1:free",
 recentCode:"recursive/flint-v1.0:free",
 vision:"nvidia/nemotron-3.5-super-vl:free",
 fallback:"google/gemma-4-26b-a4b-it:free",
});
export function modelPriority(query:string,images:number): readonly string[] {
 const normalized=query.toLocaleLowerCase("tr-TR");
 if(images>0)return [FREE_MODELS.vision,FREE_MODELS.fallback];
 if(/\b(kod|code|python|typescript|javascript|debug|programla|programlama|yazılım)\b/u.test(normalized))return [FREE_MODELS.code,FREE_MODELS.recentCode,FREE_MODELS.reasoning,FREE_MODELS.chat,FREE_MODELS.fallback];
 if(/\b(matematik|ispat|denklem|analiz|reasoning|math)\b/u.test(normalized))return [FREE_MODELS.reasoning,FREE_MODELS.chat,FREE_MODELS.fallback];
 if(/\b2026\b/u.test(normalized))return [FREE_MODELS.recentCode,FREE_MODELS.chat,FREE_MODELS.reasoning,FREE_MODELS.fallback];
 return [FREE_MODELS.chat,FREE_MODELS.fallback,FREE_MODELS.reasoning,FREE_MODELS.code,FREE_MODELS.recentCode];
}
export function accountPlan(appMetadata:unknown):"free"|"pro" {
 return appMetadata!==null&&typeof appMetadata==="object"&&(appMetadata as Record<string,unknown>).plan==="pro"?"pro":"free";
}
