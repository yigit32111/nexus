import type {Rate} from "../types.ts";

// USD / million, standard text API only, checked 2026-12-29 and 2026-12-30.
// No cache discounts, batch discounts, or off-peak discounts assumed.
export const validUntil="2027-01-28T00:00:00Z";
export const textRates:Readonly<Record<string,Rate>>={
 // https://developers.openai.com/api/docs/models/gpt-5.4-mini
 "openai/gpt-5.4-mini":{input:0.75,output:4.5},
 "openai/gpt-5.4-mini-2026-03-17":{input:0.75,output:4.5},
 // https://platform.claude.com/docs/en/about-claude/pricing
 // Standard global text requests, no explicit prompt-cache writes.
 "anthropic/claude-haiku-4-5-20251001":{input:1,output:5},
 "anthropic/claude-sonnet-4-6":{input:3,output:15},
 // https://ai.google.dev/gemini-api/docs/pricing
 // Use the higher January rate even during the introductory discount.
 "gemini/gemini-3.1-flash-lite":{input:0.25,output:1.5},
 "gemini/gemini-3.5-flash-lite":{input:0.30,output:2.50},
 "gemini/gemini-3.6-flash":{input:1.50,output:7.50},
 "gemini/gemini-3.8-flash":{input:1.50,output:7.50},
 // https://docs.mistral.ai/models/mistral-small-4-0-26-03
 "mistral/mistral-small-2603":{input:0.15,output:0.60},
 // https://console.groq.com/docs/models
 "groq/openai/gpt-oss-120b":{input:0.33,output:0.71},
 "groq/openai/gpt-oss-20b":{input:0.17,output:0.36},
 // https://api-docs.deepseek.com/quick_start/pricing/
 "deepseek/deepseek-v4-pro":{input:1.32,output:3.96},
 "deepseek/deepseek-flash":{input:0.30,output:1.20},
};
