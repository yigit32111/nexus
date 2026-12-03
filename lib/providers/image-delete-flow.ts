import {imageAssetId} from "./image-assets.ts";
export const IMAGE_DELETE_CONFIRMATION="delete-unreferenced-image-everywhere";
export function parseImageDeleteRequest(raw:unknown):string|undefined{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return undefined;
 const v=raw as Record<string,unknown>;
 if(Object.keys(v).length!==2||v.confirmation!==IMAGE_DELETE_CONFIRMATION)return undefined;
 return imageAssetId(v.assetId);
}
export type ImageDeleteOps={
 claim:(id:string)=>Promise<boolean>;
 removeAndVerifyAbsent:(id:string)=>Promise<boolean>;
 finish:(id:string)=>Promise<boolean>;
};
export type ImageDeleteResult="denied"|"deleted"|"unresolved";
/** The owner explicitly accepts deletion everywhere, including offline references.
 * Never use as an automatic cleanup job. Keep the quota held on an uncertain result.
 */
export async function deleteImageAsset(id:string,ops:ImageDeleteOps):Promise<ImageDeleteResult>{
 const assetId=imageAssetId(id);
 if(!assetId)return "denied";
 try{
  if(!await ops.claim(assetId))return "denied";
  if(!await ops.removeAndVerifyAbsent(assetId))return "unresolved";
  return await ops.finish(assetId)?"deleted":"unresolved";
 }catch{return "unresolved";}
}
