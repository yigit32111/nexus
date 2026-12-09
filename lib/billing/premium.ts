import {supportsTextChat} from "../core/chat-capability.ts";
import {isProChatModel} from "../core/plans.ts";
import {parsePrice,type CatalogModel} from "../core/model-policy.ts";

const cachePrices = ["input_cache_read", "input_cache_write", "input_cache_write_1h"];
const basePrices = new Set(["prompt", "completion", "web_search", "overrides", ...cachePrices]);
const tierPrices = new Set(["min_prompt_tokens", "prompt", "completion", ...cachePrices]);

function inputCeiling(pricing: Record<string, unknown>, prompt: number): number | null {
  const prices = cachePrices.map(key => pricing[key] == null ? 0 : parsePrice(pricing[key]));
  if (prices.some(value => value === null || value > 2 * prompt)) return null;
  return Math.max(prompt, ...prices.map(value => value ?? 0));
}

function tierOutsideContext(tier: unknown): boolean {
  if (!tier || typeof tier !== "object" || Array.isArray(tier)) return false;
  const p = tier as Record<string, unknown>;
  return typeof p.min_prompt_tokens === "number" && Number.isSafeInteger(p.min_prompt_tokens)
    && p.min_prompt_tokens >= 100_000
    && Object.entries(p).every(([key, value]) => tierPrices.has(key) && parsePrice(value) !== null);
}

export function premiumCatalog(entries:unknown, allow?: readonly string[], expanded=false): (CatalogModel & {name:string})[] {
  if(!Array.isArray(entries)) return [];
  return entries.flatMap(m=>{
    if(!m || typeof m.id !== "string" || !(allow ? allow.includes(m.id) : expanded || isProChatModel(m.id)) || m.id.startsWith("openrouter/") || m.id.endsWith(":free") || !/^[a-z0-9._-]+\/[a-z0-9._-]+(?::[a-z0-9._-]+)?$/i.test(m.id) || m.active===false ||
       !supportsTextChat(m.id,m.architecture) ||
       (Array.isArray(m.endpoints) && !m.endpoints.includes("/api/v1/chat/completions")) ||
       !Number.isSafeInteger(m.context_length) || m.context_length<4096) return [];
    const p=m.pricing, prompt=parsePrice(p?.prompt), completion=parsePrice(p?.completion);
    if(prompt===null || completion===null || prompt<=0 || completion<=0) return [];
    if(Object.entries(p).some(([key,value])=>!basePrices.has(key)&&parsePrice(value)!==0)) return [];
    // Chat completions never send web tools or cache settings. Billable requests are capped below these tiers.
    if (p.web_search != null && parsePrice(p.web_search) === null) return [];
    if (p.overrides != null && (!Array.isArray(p.overrides) || !p.overrides.every(tierOutsideContext))) return [];
    const cachedInputCeiling = inputCeiling(p, prompt);
    if (cachedInputCeiling === null || (m.expiration_date != null && !(Date.parse(m.expiration_date) > Date.now()))) return [];
    return [{created:typeof m.created==="number"&&Number.isFinite(m.created)?m.created:0,description:typeof m.description==="string"?m.description.slice(0,600):"",id:m.id,name:String(m.name||m.id),context:m.context_length,maxCompletionTokens:Number.isSafeInteger(m.top_provider?.max_completion_tokens)&&m.top_provider.max_completion_tokens>0?m.top_provider.max_completion_tokens:undefined,vision:Array.isArray(m.architecture?.input_modalities)&&m.architecture.input_modalities.includes("image"),prompt,completion,request:0,image:0,cachedInputCeiling,supported:Array.isArray(m.supported_parameters)?m.supported_parameters:[]}];
  });
}
