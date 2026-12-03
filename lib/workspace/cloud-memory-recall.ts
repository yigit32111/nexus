import {parseStoredMemorySnapshot} from "./memory-snapshot.ts";
import {relevantMemory} from "./intelligence.ts";
import {memoryConflicts} from "./memory-records.ts";
export type CloudMemoryScope={selected:boolean;off:boolean;greeting:boolean;project:boolean;gem:boolean;attachments:boolean;research:boolean;live:boolean;comparison:boolean};
export function allowCloudRecall(scope:CloudMemoryScope){
 return scope.selected&&!scope.off&&!scope.greeting&&!scope.project&&!scope.gem&&!scope.attachments&&!scope.research&&!scope.live&&!scope.comparison;
}
/** No legacy fallback. Only approved, non-conflicting records from a verified snapshot. */
export function recallCloudMemory(snapshot:unknown,query:string):string{
 const parsed=parseStoredMemorySnapshot(snapshot);
 if(!parsed)return "";
 const approved=parsed.records.filter(r=>r.approved&&!memoryConflicts(parsed.records,r).length);
 return relevantMemory(approved.map(r=>"• ["+r.category+"] "+r.text.replace(/\s+/gu," ")).join("\n"),query);
}
