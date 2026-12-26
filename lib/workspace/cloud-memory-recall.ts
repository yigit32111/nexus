import {scopedMemories} from "./memory-lifecycle.ts";
import {parseStoredMemorySnapshot} from "./memory-snapshot.ts";
import {rankCloudMemory} from "./memory-concept-ranker.ts";
import {recallCandidates} from "./memory-records.ts";
export type CloudMemoryScope={selected:boolean;off:boolean;greeting:boolean;project:boolean;gem:boolean;attachments:boolean;research:boolean;live:boolean;comparison:boolean};
export function allowCloudRecall(scope:CloudMemoryScope){
 return scope.selected&&!scope.off&&!scope.greeting&&!scope.project&&!scope.gem&&!scope.attachments&&!scope.research&&!scope.live&&!scope.comparison;
}
/** No legacy fallback. Only approved, non-conflicting records from a verified snapshot. */
export function recallCloudMemory(snapshot:unknown,query:string,maxBytes?:number):string{
 const parsed=parseStoredMemorySnapshot(snapshot);
 if(!parsed)return "";
 const approved=recallCandidates(scopedMemories(parsed.records,query));
 return rankCloudMemory(approved,query,maxBytes);
}
