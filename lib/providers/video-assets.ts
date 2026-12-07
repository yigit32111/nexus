export const VIDEO_BUCKET="nexus-private-videos";
export const MAX_VIDEO_ASSET_BYTES=48*1024*1024;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function videoAssetId(value:unknown){return typeof value==="string"&&UUID.test(value)?value.toLowerCase():null;}
export function videoAssetPath(owner:unknown,asset:unknown){
 const user=videoAssetId(owner),id=videoAssetId(asset);
 return user&&id?user+"/"+id+".mp4":null;
}
export function videoStorageAllowed(env:Record<string,string|undefined>,owner:unknown,anonymous:boolean){
 return env.NEXUS_VIDEO_STORAGE_ENABLED==="true"&&!anonymous&&!!videoAssetId(owner);
}
export function validVideoBytes(bytes:Uint8Array){
 return bytes.length>=12&&bytes.length<=MAX_VIDEO_ASSET_BYTES&&bytes[4]===102&&bytes[5]===116&&bytes[6]===121&&bytes[7]===112;
}
type Asset={id:unknown;user_id:unknown;state:unknown;bytes:unknown;created_at?:unknown};
export function ownedStoredVideo(owner:string,id:string,row:Asset|null){
 return !!row&&videoAssetId(owner)===owner&&videoAssetId(id)===id&&row.user_id===owner&&row.id===id&&row.state==="stored"&&typeof row.bytes==="number"&&Number.isSafeInteger(row.bytes)&&row.bytes>=12&&row.bytes<=MAX_VIDEO_ASSET_BYTES;
}
export type VideoSaveOps={reserve:(id:string,bytes:number)=>Promise<boolean>;upload:(path:string,bytes:Uint8Array)=>Promise<boolean>;commit:(id:string,bytes:number)=>Promise<boolean>};
/** Unknown writes retain the reservation; never repeat generation or overwrite a file. */
export async function persistPrivateVideo(owner:string,id:string,bytes:Uint8Array,ops:VideoSaveOps){
 const path=videoAssetPath(owner,id);
 if(!path||!validVideoBytes(bytes))return "invalid";
 try{if(!await ops.reserve(id,bytes.length))return "denied";}
 catch{return "unresolved";}
 try{
  if(!await ops.upload(path,bytes))return "unresolved";
  if(!await ops.commit(id,bytes.length))return "unresolved";
  return "stored";
 }catch{return "unresolved";}
}
export async function readOwnedVideo(owner:string,id:string,ops:{find:(owner:string,id:string)=>Promise<Asset|null>;download:(path:string)=>Promise<Uint8Array|null>}){
 const path=videoAssetPath(owner,id);
 if(!path)return null;
 const row=await ops.find(owner,id);
 if(!ownedStoredVideo(owner,id,row))return null;
 const bytes=await ops.download(path);
 return bytes&&bytes.length===row?.bytes&&validVideoBytes(bytes)?bytes:null;
}
