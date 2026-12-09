export const APPEARANCE_ACCENTS=[{id:"default",label:"Varsayılan"},{id:"ocean",label:"Okyanus"},{id:"lavender",label:"Lavanta"},{id:"sage",label:"Adaçayı"}] as const;
export type Appearance={accent:typeof APPEARANCE_ACCENTS[number]["id"];density:"comfortable"|"compact";motion:"system"|"reduced"};
export function normalizeAppearance(input:unknown):Appearance{
 const v=input&&typeof input==="object"&&!Array.isArray(input)?input as Record<string,unknown>:{};
 return {accent:v.accent==="ocean"||v.accent==="lavender"||v.accent==="sage"?v.accent:"default",density:v.density==="compact"?"compact":"comfortable",motion:v.motion==="reduced"?"reduced":"system"};
}
