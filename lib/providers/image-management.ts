import {imageAssetId,MAX_STORED_IMAGE_BYTES} from "./image-assets.ts";
export type ImageInventoryRow={assetId:string;state:"reserved"|"stored"|"orphaned"|"deleting";bytes:number;references:number|null;complete:boolean;canDelete:boolean};
export function parseImageInventory(raw:unknown):ImageInventoryRow[]|null{
 if(!Array.isArray(raw)||raw.length>50)return null;
 const rows:ImageInventoryRow[]=[],ids=new Set<string>();
 for(const value of raw){
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const id=imageAssetId(value.asset_id),state=value.asset_state,bytes=value.asset_bytes,refs=value.reference_count,complete=value.inventory_complete;
  if(!id||ids.has(id)||!["reserved","stored","orphaned","deleting"].includes(state)||!Number.isSafeInteger(bytes)||bytes<1||bytes>MAX_STORED_IMAGE_BYTES||typeof complete!=="boolean")return null;
  if(complete?(!Number.isSafeInteger(refs)||refs<0):refs!==null)return null;
  ids.add(id);rows.push({assetId:id,state,bytes,references:refs,complete,canDelete:complete&&refs===0&&state!=="reserved"});
 }
 return rows;
}
export function imageDeletionEnabled(env:Record<string,string|undefined>){return env.NEXUS_IMAGE_STORAGE_DELETE_ENABLED==="true";}
export function verifiedObjectAbsent(data:unknown,filename:string){
 return Array.isArray(data)&&data.length<100&&data.every(item=>item&&typeof item.name==="string"&&item.name!==filename);
}
