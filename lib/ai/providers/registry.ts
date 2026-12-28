import type {Provider} from "../types.ts";

type Definition={base:string;models?:string;chat?:string;auth?:"anthropic"|"google";verify?:string};
// No address is supplied by the caller. Redirects are rejected by the transport.
export const registry:Record<Provider,Definition>={
 openai:{base:"https://api.openai.com/v1"},
 anthropic:{base:"https://api.anthropic.com/v1",auth:"anthropic",chat:"/messages"},
 gemini:{base:"https://generativelanguage.googleapis.com/v1beta",auth:"google",chat:"/openai/chat/completions"},
 openrouter:{base:"https://openrouter.ai/api/v1",models:"/models/user",verify:"/key"},
 llmgateway:{base:"https://api.llmgateway.io/v1",verify:"/credits"},
 groq:{base:"https://api.groq.com/openai/v1"},
 deepseek:{base:"https://api.deepseek.com"},
 mistral:{base:"https://api.mistral.ai/v1"},
 xai:{base:"https://api.x.ai/v1"},
 together:{base:"https://api.together.ai/v1"},
 fireworks:{base:"https://api.fireworks.ai/inference/v1"},
 cohere:{base:"https://api.cohere.ai",models:"/v1/models?endpoint=chat",chat:"/compatibility/v1/chat/completions"},
};
export function headers(provider:Provider,key:string):Record<string,string>{
 const auth=registry[provider].auth;
 if(auth==="anthropic")return {"x-api-key":key,"anthropic-version":"2023-06-01"};
 if(auth==="google")return {"x-goog-api-key":key};
 return {Authorization:"Bearer "+key};
}
