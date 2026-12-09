import {imageAssetId,imageAssetPath,MAX_STORED_IMAGE_BYTES,validStoredImage} from "./image-assets.ts";
export type ImageReadOps={
 findStored:(accountId:string,assetId:string)=>Promise<unknown>;
 download:(path:string)=>Promise<Blob|null>;
};
/** The caller derives account from verified authentication. Revalidate metadata
 * before touching private storage; missing, foreign, deleting or invalid rows
 * are indistinguishable from absent storage objects. */
export async function readPrivateImage(account:unknown,asset:unknown,ops:ImageReadOps):Promise<Uint8Array|null>{
 const owner=imageAssetId(account),id=imageAssetId(asset);
 const path=imageAssetPath(owner,id);
 if(!owner||!id||!path)return null;
 try{
  const row=await ops.findStored(owner,id);
  if(!row||typeof row!=="object"||Array.isArray(row))return null;
  const {user_id,id:recordId,state,bytes}=row as Record<string,unknown>;
  if(user_id!==owner||recordId!==id||state!=="stored"||typeof bytes!=="number"||!Number.isSafeInteger(bytes)||bytes<1||bytes>MAX_STORED_IMAGE_BYTES)return null;
  const object=await ops.download(path);
  if(!object||object.size!==bytes)return null;
  const result=new Uint8Array(await object.arrayBuffer());
  return result.length===bytes&&validStoredImage(result)?result:null;
 }catch{return null;}
}
