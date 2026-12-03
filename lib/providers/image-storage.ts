import "server-only";
import {createAdminClient} from "../../utils/supabase/admin";
import {isCoreOwnerId} from "../core/permissions";
import {IMAGE_ASSET_BUCKET,MAX_STORED_IMAGE_BYTES,imageAssetPath,imageStorageEnabled,validStoredImage} from "./image-assets";
import type {ImagePersistenceOps} from "./image-persistence-flow";
/** All operations are scoped to a server-verified owner, never a client-supplied account. */
export function imagePersistenceOps(verifiedOwnerId:string):ImagePersistenceOps|undefined{
 if(!imageStorageEnabled(process.env)||!isCoreOwnerId(verifiedOwnerId))return undefined;
 const rpc=async(name:string,args:Record<string,unknown>)=>{
  const {data,error}=await createAdminClient().rpc(name,args).abortSignal(AbortSignal.timeout(5000));
  if(error)throw Error("image_storage_unavailable");
  return data===true;
 };
 return {
  reserve:(id,bytes)=>rpc("nexus_image_storage_reserve",{p_user:verifiedOwnerId,p_asset:id,p_bytes:bytes}),
  commit:(id,bytes)=>rpc("nexus_image_storage_commit",{p_user:verifiedOwnerId,p_asset:id,p_bytes:bytes}),
  releaseUnused:id=>rpc("nexus_image_storage_release_unused",{p_user:verifiedOwnerId,p_asset:id}),
  upload:async(assetId,bytes)=>{
   const path=imageAssetPath(verifiedOwnerId,assetId);
   if(!path||!validStoredImage(bytes))return false;
   const {error}=await createAdminClient().storage.from(IMAGE_ASSET_BUCKET).upload(path,Uint8Array.from(bytes),{contentType:"image/jpeg",upsert:false,cacheControl:"0"});
   return !error;
  }
 };
}
export async function loadGeneratedImage(verifiedOwnerId:string,assetId:string):Promise<Uint8Array|null>{
 if(!imageStorageEnabled(process.env)||!isCoreOwnerId(verifiedOwnerId))return null;
 const path=imageAssetPath(verifiedOwnerId,assetId);
 if(!path)return null;
 try{
  const admin=createAdminClient();
  const {data:record,error:recordError}=await admin.from("nexus_image_storage_assets").select("bytes,state").eq("user_id",verifiedOwnerId).eq("id",assetId).eq("state","stored").maybeSingle();
  if(recordError||!record||!Number.isSafeInteger(record.bytes)||record.bytes<1||record.bytes>MAX_STORED_IMAGE_BYTES)return null;
  const {data,error}=await admin.storage.from(IMAGE_ASSET_BUCKET).download(path);
  if(error||!data||data.size!==record.bytes)return null;
  const bytes=new Uint8Array(await data.arrayBuffer());
  return validStoredImage(bytes)?bytes:null;
 }catch{return null;}
}
