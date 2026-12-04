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
/** Shared task classification for routing preferences and scoring; handle Turkish inflections. */
export function routingTask(query:string,images:number,inputTokens=0):"vision"|"code"|"reasoning"|"long"|"chat" {
 if(images>0)return "vision";
 const q=query.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");
 // Prefer a coding model for actual implementation/debug tasks, not every mention of a product.
 const implementation=/\b(?:yaz|yazin|olustur\w*|gelistir\w*|duzelt\w*|calismiyor|coz\w*|debug\w*|implement\w*|fix\w*|build\w*|write|sorgu\w*|hata\w*|error\w*|exception\w*)\b/u;
 const technical=/\b(?:sql|postgresql|mysql|sqlite|react|next\.js|node\.js|html|css|rust|golang|java|csharp|api|endpoint\w*|fonksiyon\w*|function\w*|unit test|regresyon test\w*)\b/u;
 const codeBlock=/```(?:python|javascript|typescript|js|ts|tsx|jsx|sql|rust|java|csharp|cpp|html|css|bash|json|go)(?:\s|$)/u.test(q);
 const errorTrace=/\b(?:typeerror|referenceerror|syntaxerror|traceback|stack trace|nullpointerexception)\b/u.test(q);
 if(/\b(?:kod\w*|code|python|typescript|javascript|debug|programla\w*|yazilim\w*|algoritma\w*)\b/u.test(q)||codeBlock||errorTrace||technical.test(q)&&implementation.test(q))return "code";
 // Recognize short numeric problems and common reasoning requests without requiring the word "math".
 const arithmetic=/^\s*\d{1,12}(?:[.,]\d+)?\s*[+*×÷/%−-]\s*\d{1,12}(?:[.,]\d+)?(?:\s*[+*×÷/%−-]\s*\d{1,12}(?:[.,]\d+)?){0,4}\s*(?:=\s*\??|kac eder|kac|nedir|\?)?\s*[.!?]?$/u.test(q);
 if(arithmetic||/\b(?:matematik\w*|ispat\w*|denklem\w*|analiz\w*|reasoning|math|karsilastir\w*|mantik\w*|hesapla\w*|olasili[kg]\w*|turev\w*|integral\w*|geometri\w*|istatistik\w*|optimizasyon\w*|tradeoffs|prove|solve)\b/u.test(q))return "reasoning";
 if(inputTokens>12000||query.length>1200)return "long";
 return "chat";
}
export function modelPriority(query:string,images:number,inputTokens=0): readonly string[] {
 switch(routingTask(query,images,inputTokens)){
  case "vision":return [FREE_MODELS.vision,FREE_MODELS.fallback];
  case "code":return [FREE_MODELS.code,FREE_MODELS.recentCode,FREE_MODELS.reasoning,FREE_MODELS.chat,FREE_MODELS.fallback];
  case "reasoning":
  case "long":return [FREE_MODELS.reasoning,FREE_MODELS.chat,FREE_MODELS.fallback];
  default:return [FREE_MODELS.chat,FREE_MODELS.fallback,FREE_MODELS.reasoning,FREE_MODELS.code,FREE_MODELS.recentCode];
 }
}
export function accountPlan(appMetadata:unknown):"free"|"pro" {
 return appMetadata!==null&&typeof appMetadata==="object"&&(appMetadata as Record<string,unknown>).plan==="pro"?"pro":"free";
}
