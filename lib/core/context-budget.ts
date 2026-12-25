/** Soft UTF-8 history/evidence targets. Not tokenizer counts or hard quota limits. */
export function contextBudget(mode:unknown){
 if(mode==="fast")return {recentBytes:12000,referenceBytes:1400,evidenceChars:2400};
 if(mode==="deep")return {recentBytes:32000,referenceBytes:2200,evidenceChars:6000};
 return {recentBytes:24000,referenceBytes:2200,evidenceChars:3600};
}
export const utf8Bytes=(text:string)=>new TextEncoder().encode(text).byteLength;

/** Keep complete turns. The router applies the final provider-specific limits. */
export function historyStart(messages:readonly {role:string;content:unknown}[],lastUser:number,available:number){
 let used=0,start=lastUser;
 for(let i=lastUser-1;i>=0;i--){
  used+=utf8Bytes(JSON.stringify(messages[i]))+1;
  if(used>available)break;
  if(messages[i].role==="user")start=i;
 }
 return start;
}
