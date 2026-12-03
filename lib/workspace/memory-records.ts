import type {MemoryItem} from "../../types/nexus";
export const MEMORY_RECORD_LIMIT=100;
const normalized=(text:string)=>text.trim().replace(/\s+/gu," ").normalize("NFC");
const key=(text:string)=>normalized(text).toLocaleLowerCase("tr-TR");
/** Suggestions never replace approved memories or silently evict records. */
export function addMemoryRecord(records:MemoryItem[],candidate:MemoryItem):MemoryItem[]{
 const text=normalized(candidate.text).slice(0,240);
 if(!text)return records;
 const duplicate=records.find(item=>key(item.text)===key(text));
 if(duplicate){
  if(!candidate.approved||duplicate.approved)return records;
  return records.map(item=>item.id===duplicate.id?{...item,text,category:candidate.category,approved:true}:item);
 }
 if(records.length>=MEMORY_RECORD_LIMIT)return records;
 return [{...candidate,text},...records];
}
