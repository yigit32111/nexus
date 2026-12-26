import {scopedMemories} from "./memory-lifecycle.ts";
import {recallCandidates} from "./memory-records.ts";
import {parseMemoryRecords} from "./memory-snapshot.ts";
import type {MemoryItem,Message,Prefs} from "../../types/nexus";

export function memoryLines(records:readonly MemoryItem[],query:string){
 return recallCandidates(scopedMemories(records,query))
  .filter(item=>!/[\r\n]/.test(item.text))
  .map(item=>"• ["+item.category+"] "+item.text);
}

export function needsMemorySettings(prefs:Record<string,unknown>,memory:unknown,count:number){
 return prefs.memoryMode!=="off"&&(prefs.cloudMemory===true||prefs.historyRecall===true||
   typeof memory==="string"&&!!memory.trim()||count>32);
}

const cutoff=(value:unknown)=>typeof value==="number"&&Number.isSafeInteger(value)&&value>0?value:0;

// A stale device can reduce consent, never grant it. Only a verified and still
// visible record can be used for recall or project-derived public search terms.
export function memoryConsent(request:Record<string,unknown>,current:unknown,saved:Partial<Prefs>|undefined,query:string,project:boolean){
 const enabled=request.memoryMode!=="off"&&!!saved&&(saved.memoryMode==="hybrid"||saved.memoryMode==="manual");
 const hybrid=enabled&&request.memoryMode==="hybrid"&&saved?.memoryMode==="hybrid";
 const cloud=enabled&&request.cloudMemory===true&&saved?.cloudMemory===true;
 const legacy=enabled&&request.cloudMemory!==true&&saved?.cloudMemory!==true;
 const visible=new Set(typeof current==="string"?current.slice(0,24000).split("\n"):[]);
 const records=legacy&&!project&&visible.size?parseMemoryRecords(saved?.memoryItems):null;
 const memory=records?memoryLines(records,query).filter(line=>visible.has(line)).join("\n"):"";
 const before=Math.max(cutoff(request.memoryForgetBefore),cutoff(saved?.memoryForgetBefore));
 return {memory,cloudMemory:cloud,
  historyRecall:legacy&&hybrid&&request.historyRecall===true&&saved?.historyRecall===true,
  openaiMemory:!!memory&&hybrid&&request.openaiMemory===true&&saved?.openaiMemory===true,
  projectResearch:!!memory&&request.projectResearch===true&&saved?.projectResearch===true,
  memoryForgetBefore:before,
  skipHistorySummary:!legacy||request.skipHistorySummary===true||before>0,
 };
}

export function summaryRestricted(messages:readonly Message[],prefs:Prefs){
 // Current conversation turns stay available as ordinary chat. Do not
 // manufacture a second, persistent-looking summary of paused turns.
 return prefs.memoryMode==="off"||prefs.cloudMemory===true||!!prefs.memoryForgetBefore||
  messages.slice(-50).some(m=>m.memoryExcluded||m.pendingTurn);
}
