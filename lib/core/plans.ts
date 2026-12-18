import {spellingHint,foldIntent,quantitativeProblem} from "./local-intent.ts";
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
 const q=foldIntent(query);
 // Prefer a coding model for actual implementation/debug tasks, not every mention of a product.
 const implementation=/\b(?:yaz|yazin|olustur\w*|gelistir\w*|duzelt\w*|calismiyor|coz\w*|debug\w*|implement\w*|fix\w*|build\w*|write|sorgu\w*|hata\w*|error\w*|exception\w*)\b/u;
 const technical=/\b(?:sql|postgresql|mysql|sqlite|react|next\.js|node\.js|html|css|rust|golang|java|csharp|api|endpoint\w*|fonksiyon\w*|function\w*|unit test|regresyon test\w*)\b/u;
 const codeBlock=/```(?:python|javascript|typescript|js|ts|tsx|jsx|sql|rust|java|csharp|cpp|html|css|bash|json|go)(?:\s|$)/u.test(q);
 const errorTrace=/\b(?:typeerror|referenceerror|syntaxerror|traceback|stack trace|nullpointerexception)\b/u.test(q);
 const referenceLookup=/\b(?:(?:http )?(?:durum kod\w*|status code)|(?:latest|stable|guncel|en son) (?:stable )?(?:python|javascript|typescript) (?:release|surum\w*|version))\b/u.test(q);
 const programming=/\b(?:kod\w*|code|python|typescript|javascript|debug|programla\w*|yazilim\w*|algoritma\w*)\b/u.test(q);
 if(codeBlock||errorTrace||technical.test(q)&&(implementation.test(q)||/\b(?:css|html) ile\b/u.test(q))
  ||programming&&(!referenceLookup||implementation.test(q)))return "code";
 // Multi-premise logic and ordering questions in Turkish. A single time
 // reference or a casual quantifier is insufficient to change the model.
 if(q.length<=600){
  const ordering=q.match(/\b[a-z]+['’]?[dt][ae]n\s+(?:once|sonra)\b/gu);
  if(ordering&&ordering.length>=2&&/\b(?:ilk|son|sirala\w*|kacinci|kim|hangisi)\b/u.test(q))return "reasoning";
  const premises=q.match(/\b(?:tum|butun|bazi|hicbir|her)\s+[a-z]+/gu);
  if(premises&&premises.length>=2&&/\b(?:mutlaka|zorunlu\w*|kesin\w*|cikarim\w*|sonuc\w*)\b/u.test(q))return "reasoning";
 }
 // Recognize short numeric problems and common reasoning requests without requiring the word "math".
 const equation=/^(?:\s*[\d.,()+*×÷/%−a-z -]+\s*=\s*[\d.,()+*×÷/%−a-z -]+)(?:\s*(?:x|y|z|[a-z])\s*(?:kac|nedir|\?))?[?.!\s]*$/u;
 const shortEquation=q.length<=120&&/\d/.test(q)&&/[=]/.test(q)&&equation.test(q);
 const arithmetic=/^\s*\d{1,12}(?:[.,]\d+)?\s*[+*×÷/%−-]\s*\d{1,12}(?:[.,]\d+)?(?:\s*[+*×÷/%−-]\s*\d{1,12}(?:[.,]\d+)?){0,4}\s*(?:=\s*\??|kac eder|kac|nedir|\?)?\s*[.!?]?$/u.test(q);
 if(shortEquation||arithmetic||quantitativeProblem(q)||/\b(?:matematik\w*|ispat\w*|denklem\w*|analiz\w*|reasoning|math|karsilastir\w*|mantik\w*|hesapla\w*|olasili[kg]\w*|turev\w*|integral\w*|geometri\w*|istatistik\w*|optimizasyon\w*|tradeoffs|prove|solve)\b/u.test(q))return "reasoning";
 if(q.length<=400){
  const hint=spellingHint(q);
  if(hint)return hint;
 }
 if(inputTokens>12000||query.length>1200)return "long";
 return "chat";
}
/** Local task hint only; never send earlier message text to a separate planner or search provider. */
export function contextualRoutingHint(turns:readonly {role:string;content:unknown}[],refinement=false):string{
 const last=turns.at(-1);
 if(last?.role!=="user"||typeof last.content!=="string")return "";
 const normalize=(text:string)=>text.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"").trim().replace(/[.!?]+$/u,"").trim();
 const followup=(text:string)=>/^(?:devam(?: et)?|devam er|de vam|kaldigin yerden devam et|sonraki adim|siradaki adim|continue|go on|keep going|next step|daha detayli|daha ayrintili|daha kisa|daha basit|daha sade|orneklerle acikla|adim adim acikla)$/u.test(normalize(text));
 if(!refinement&&!followup(last.content))return "";
 // Stop at the nearest substantive user request. Do not let assistant text dictate model choice.
 for(const turn of turns.slice(-16,-1).reverse()){
  if(turn.role!=="user"||typeof turn.content!=="string"||!turn.content.trim()||followup(turn.content))continue;
  const task=routingTask(turn.content.slice(0,2000),0);
  return task==="code"?" kod":task==="reasoning"?" analiz":"";
 }
 return "";
}
export function modelPriority(query:string,images:number,inputTokens=0): readonly string[] {
 return modelPriorityForTask(routingTask(query,images,inputTokens));
}
/** Reuse an already classified task without normalizing or scanning the query again. */
export function modelPriorityForTask(task:ReturnType<typeof routingTask>): readonly string[] {
 switch(task){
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
