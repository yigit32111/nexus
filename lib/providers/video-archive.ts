import {MAX_VIDEO_ASSET_BYTES,videoAssetId} from "./video-assets.ts";
export type ArchiveVideo={id:string;bytes:number;createdAt:string;url:string};
export function parseVideoArchive(value:unknown):ArchiveVideo[]|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const rows=(value as {videos?:unknown}).videos;
 if(!Array.isArray(rows)||rows.length>10)return null;
 const result:ArchiveVideo[]=[],seen=new Set<string>();
 for(const row of rows){
  if(!row||typeof row!=="object"||Array.isArray(row))return null;
  const {id,bytes,createdAt}=row;
  if(!videoAssetId(id)||videoAssetId(id)!==id||seen.has(id)||!Number.isSafeInteger(bytes)||bytes<12||bytes>MAX_VIDEO_ASSET_BYTES||typeof createdAt!=="string"||!Number.isFinite(Date.parse(createdAt)))return null;
  seen.add(id);result.push({id,bytes,createdAt,url:"/api/video/assets/"+id});
 }
 return result;
}
