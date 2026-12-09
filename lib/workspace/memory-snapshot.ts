import type {MemoryItem,MemoryCategory} from "../../types/nexus";
export const MEMORY_SNAPSHOT_MAX_BYTES=65536;
const categories=new Set(["Profil","Tercih","Hedef","Proje","Diğer"]);
const recordKeys=["id","text","category","approved","createdAt"];
export type MemorySnapshot={revision:number;records:MemoryItem[]};
export function memoryRevision(value:unknown,allowZero=true):number|undefined{
 const n=typeof value==="string"&&/^\d{1,16}$/.test(value)?Number(value):value;
 return typeof n==="number"&&Number.isSafeInteger(n)&&n>=(allowZero?0:1)?n:undefined;
}
export function parseMemoryRecords(value:unknown):MemoryItem[]|null{
 if(!Array.isArray(value)||value.length>100)return null;
 const ids=new Set<string>(),records:MemoryItem[]=[];
 for(const raw of value){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
  if(Object.keys(raw).length!==5||recordKeys.some(k=>!Object.hasOwn(raw,k)))return null;
  const {id,text,category,approved,createdAt}=raw;
  if(typeof id!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(id)||ids.has(id)
   ||typeof text!=="string"||!text.trim()||text.length>240||text.includes("\0")
   ||typeof category!=="string"||!categories.has(category)||typeof approved!=="boolean"
   ||typeof createdAt!=="number"||!Number.isSafeInteger(createdAt)||createdAt<0||createdAt>9999999999999)return null;
  ids.add(id);records.push({id,text,category:category as MemoryCategory,approved,createdAt});
 }
 if(new TextEncoder().encode(JSON.stringify(records)).byteLength>MEMORY_SNAPSHOT_MAX_BYTES-256)return null;
 return records;
}
export function parseMemorySnapshotWrite(value:unknown):MemorySnapshot|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const v=value as Record<string,unknown>;
 if(Object.keys(v).length!==2||!Object.hasOwn(v,"revision")||!Object.hasOwn(v,"records")||typeof v.revision!=="number")return null;
 const revision=memoryRevision(v.revision),records=parseMemoryRecords(v.records);
 return revision===undefined||revision>=Number.MAX_SAFE_INTEGER||records===null?null:{revision,records};
}
export function parseStoredMemorySnapshot(value:unknown):MemorySnapshot|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const v=value as Record<string,unknown>;
 const revision=memoryRevision(v.revision,false),records=parseMemoryRecords(v.records);
 return revision===undefined||records===null?null:{revision,records};
}
