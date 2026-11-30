/** Soft UTF-8 history/evidence targets. Not tokenizer counts or hard quota limits. */
export function contextBudget(mode:unknown){
 if(mode==="fast")return {recentBytes:12000,referenceBytes:1400,evidenceChars:2400};
 if(mode==="deep")return {recentBytes:32000,referenceBytes:2200,evidenceChars:6000};
 return {recentBytes:24000,referenceBytes:2200,evidenceChars:3600};
}
export const utf8Bytes=(text:string)=>new TextEncoder().encode(text).byteLength;
