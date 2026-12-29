import type {Rate} from "../types.ts";

// USD / million, standard text API only, checked 2026-12-29.
// No cache discounts, batch discounts, or off-peak discounts assumed.
export const validUntil="2027-01-28T00:00:00Z";
export const textRates:Readonly<Record<string,Rate>>={
 // https://console.groq.com/docs/models
 "groq/openai/gpt-oss-120b":{input:0.33,output:0.71},
 "groq/openai/gpt-oss-20b":{input:0.17,output:0.36},
 // https://api-docs.deepseek.com/quick_start/pricing/
 "deepseek/deepseek-v4-pro":{input:1.32,output:3.96},
 "deepseek/deepseek-flash":{input:0.30,output:1.20},
};
