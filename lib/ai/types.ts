export type FundingSource="nexus_free"|"nexus_credits"|"personal_api";
export const names={openai:"OpenAI",anthropic:"Anthropic",gemini:"Google Gemini",openrouter:"OpenRouter",llmgateway:"LLM Gateway",groq:"Groq",deepseek:"DeepSeek",mistral:"Mistral AI",xai:"xAI",together:"Together AI",fireworks:"Fireworks AI",cohere:"Cohere"} as const;
export type Provider=keyof typeof names;
export const isProvider=(id:unknown):id is Provider=>typeof id==="string"&&Object.hasOwn(names,id);
export const providers=Object.keys(names) as Provider[];
export type ByokFlags={enabled:boolean;accepting:boolean;disabled:Provider[]};
export type Rate={input:number;output:number};
export type Model={id:string;ceiling?:Rate;context?:number;vision?:boolean;tools?:boolean;reasoning?:boolean;rate?:Rate};
export type Budget={daily:number|null;monthly:number|null;perRequest:number|null;threshold:50|75|90|100;paused:boolean};
export type Connection={id:string;provider:Provider;label:string;last_four:string;enabled:boolean;verified_at:string;models:Model[];budget:Budget;status:string};
export type Usage={input?:number;output?:number;cached?:number;reported?:number};
export type Turn={role:"assistant"|"user";content:string};
export const uuid=(s:unknown):s is string=>typeof s==="string"&&/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(s);
export const validModel=(s:unknown):s is string=>typeof s==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,99}(?::[a-zA-Z0-9_-]{1,20})?$/.test(s);
export const identity=(c:Pick<Connection,"id"|"provider">,model:string)=>`byok/${c.provider}/${c.id}/${model}`;
export function personalTarget(value:unknown){
 if(typeof value!=="string"||value.length>180)return;
 const [prefix,provider,id,...parts]=value.split("/");
 const model=parts.join("/");
 if(prefix==="byok"&&isProvider(provider)&&uuid(id)&&validModel(model))return {provider,id,model};
}
export const messages={
 INVALID_API_KEY:["API anahtarın doğrulanamadı.","Could not verify your key."],
 REVOKED_API_KEY:["Anahtar iptal edilmiş.","The key has been revoked."],
 INSUFFICIENT_BALANCE:["Sağlayıcı bakiyesi yetersiz.","Insufficient provider balance."],
 RATE_LIMIT_EXCEEDED:["Kullanım limitine ulaştın.","Rate limit reached."],
 MODEL_NOT_FOUND:["Model bulunamadı.","Model not found."],
 MODEL_NOT_AVAILABLE:["Model kullanılamıyor.","Model unavailable."],
 MODEL_ACCESS_DENIED:["Model erişimine izin verilmedi.","Model access denied."],
 UNSUPPORTED_CAPABILITY:["Bu bağlantı yalnız metin sohbetini destekliyor.","This connection supports text chat only."],
 PROVIDER_UNAVAILABLE:["Sağlayıcı kullanılamıyor.","Provider unavailable."],
 CONNECTION_TIMEOUT:["Bağlantı zaman aşımına uğradı.","Connection timed out."],
 STREAM_INTERRUPTED:["Yanıt kesildi.","Response interrupted."],
 PRICE_UNAVAILABLE:["Bu modelin güncel fiyatı doğrulanamadı. Limitin korunması için istek gönderilmedi.","No current price is verified for this model. Your request was blocked to protect your limit."],
 BUDGET_EXCEEDED:["İşlem kişisel API limitini aşabilir. Daha ekonomik model veya Auto seç ya da limitleri düzenle.","This may exceed your API budget. Choose a cheaper model, Auto, or edit limits."],
 CONNECTION_DISABLED:["Bağlantı kapalı.","Connection disabled."],
 POLICY_CHANGED:["Ayarlar başka bir oturumda değişti. Güncel ayarları kontrol edin.","Settings changed in another session. Check the current settings."],
 ACCOUNT_MISMATCH:["Oturum değişti.","Account changed."],
 UNKNOWN_PROVIDER_ERROR:["İşlem tamamlanamadı.","The operation failed."],
 NETWORK_ERROR:["Bağlantı kurulamadı.","Connection failed."],
 UNVERIFIED:["Bağlantı doğrulanamadı.","Unverified connection."],
} as const;
export type Failure=keyof typeof messages;
export class PersonalError extends Error{
 readonly code:Failure;
 constructor(code:Failure){super(code);this.code=code;}
}
export function failure(e:unknown):Failure{
 if(e instanceof PersonalError)return e.code;
 if(e instanceof Error&&e.name==="TimeoutError")return "CONNECTION_TIMEOUT";
 if(e instanceof Error&&e.name==="AbortError")return "STREAM_INTERRUPTED";
 return e instanceof TypeError?"NETWORK_ERROR":"UNKNOWN_PROVIDER_ERROR";
}
