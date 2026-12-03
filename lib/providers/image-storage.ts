import "server-only";
import {createAdminClient} from "../../utils/supabase/admin";
import {isCoreOwnerId} from "../core/permissions";
import {IMAGE_ASSET_BUCKET,MAX_STORED_IMAGE_BYTES,imageAssetPath,imageStorageEnabled,validStoredImage} from "./image-assets";
/** Internal storage adapter. Never expose arbitrary upload paths or admin credentials.
 * Generation integration is deliberately deferred until capacity and cleanup controls exist.
 */
export async function storeGeneratedImage(verifiedOwnerId:string,bytes:Uint8Array):Promise<string|null>{
 if(!imageStorageEnabled(process.env)||!isCoreOwnerId(verifiedOwnerId)||!validStoredImage(bytes))return null;
 const assetId=crypto.randomUUID();
 const path=imageAssetPath(verifiedOwnerId,assetId);
 if(!path)return null;
 try{
  const {error}=await createAdminClient().storage.from(IMAGE_ASSET_BUCKET).upload(path,Uint8Array.from(bytes),{contentType:"image/jpeg",upsert:false,cacheControl:"0"});
  return error?null:assetId;
 }catch{return null;}
}
export async function loadGeneratedImage(verifiedOwnerId:string,assetId:string):Promise<Uint8Array|null>{
 if(!imageStorageEnabled(process.env)||!isCoreOwnerId(verifiedOwnerId))return null;
 const path=imageAssetPath(verifiedOwnerId,assetId);
 if(!path)return null;
 try{
  const {data,error}=await createAdminClient().storage.from(IMAGE_ASSET_BUCKET).download(path);
  if(error||!data||data.size>MAX_STORED_IMAGE_BYTES)return null;
  const bytes=new Uint8Array(await data.arrayBuffer());
  return validStoredImage(bytes)?bytes:null;
 }catch{return null;}
}
