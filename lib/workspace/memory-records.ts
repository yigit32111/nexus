import type {MemoryItem} from "../../types/nexus";
export const MEMORY_RECORD_LIMIT=100;
const normalized=(text:string)=>text.trim().replace(/\s+/gu," ").normalize("NFC");
const key=(text:string)=>normalized(text).toLocaleLowerCase("tr-TR");
/** Suggestions never replace approved memories or silently evict records. */
export function addMemoryRecord(records:MemoryItem[],candidate:MemoryItem):MemoryItem[]{
 const text=normalized(candidate.text).slice(0,240);
 if(!text)return records;
 if(candidate.approved&&memoryConflicts(records,{...candidate,text}).length)return records;
 const duplicate=records.find(item=>key(item.text)===key(text));
 if(duplicate){
  if(!candidate.approved||duplicate.approved)return records;
  return records.map(item=>item.id===duplicate.id?{...item,text,category:candidate.category,approved:true}:item);
 }
 if(records.length>=MEMORY_RECORD_LIMIT)return records;
 return [{...candidate,text},...records];
}

/** Conservative single-value fields only. Compound records and multi-value preferences are not guessed. */
function profileField(item:Pick<MemoryItem,"text"|"category">):{field:"name"|"age";value:string}|undefined{
 if(item.category!=="Profil")return undefined;
 const text=key(item.text).replace(/\.$/u,"");
 const name=text.match(/^(?:benim )?(?:ad[ıi]m|ismim)(?:\s*[:=]\s*|\s+)([\p{L}][\p{L}'’-]{1,39}(?:\s+[\p{L}][\p{L}'’-]{1,39})?)$/u);
 if(name)return {field:"name",value:name[1]};
 const age=text.match(/^(?:ben )?(\d{1,3}) ya[şs][ıi]nday[ıi]m$/u)??text.match(/^(?:benim )?ya[şs][ıi]m(?:\s*[:=]\s*|\s+)(\d{1,3})$/u);
 if(age&&Number(age[1])>=1&&Number(age[1])<=120)return {field:"age",value:String(Number(age[1]))};
 return undefined;
}
export function memoryConflicts(records:readonly MemoryItem[],candidate:Pick<MemoryItem,"id"|"text"|"category">):MemoryItem[]{
 const field=profileField(candidate);
 if(!field)return [];
 return records.filter(item=>{
  if(!item.approved||item.id===candidate.id)return false;
  const existing=profileField(item);
  return existing?.field===field.field&&existing.value!==field.value;
 });
}
export function approveMemoryRecord(records:MemoryItem[],id:string):MemoryItem[]{
 const item=records.find(record=>record.id===id);
 if(!item||item.approved||memoryConflicts(records,item).length)return records;
 if(records.some(record=>record.id!==id&&record.approved&&key(record.text)===key(item.text)))return records;
 return records.map(record=>record.id===id?{...record,approved:true}:record);
}
export function editMemoryRecord(records:MemoryItem[],id:string,value:string):MemoryItem[]{
 const item=records.find(record=>record.id===id),text=normalized(value).slice(0,240);
 if(!item||!text||records.some(record=>record.id!==id&&key(record.text)===key(text)))return records;
 const candidate={...item,text};
 if(item.approved&&memoryConflicts(records,candidate).length)return records;
 return records.map(record=>record.id===id?candidate:record);
}
