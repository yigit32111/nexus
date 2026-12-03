import "server-only";
import {createAdminClient} from "../../utils/supabase/admin";
import {isCoreOwnerId} from "../core/permissions";
import {IMAGE_ASSET_BUCKET,imageAssetPath,imageStorageEnabled,imageHistoryAccessAllowed,validStoredImage} from "./image-assets";
import {readPrivateImage} from "./image-read-flow";
import type {ImagePersistenceOps} from "./image-persistence-flow";
const boundedReadFetch:typeof fetch=(input,init)=>{
 const signals=[AbortSignal.timeout(5000)];
 if(input instanceof Request)signals.push(input.signal);
 if(init?.signal)signals.push(init.signal);
 return fetch(input,{...init,redirect:"error",cache:"no-store",signal:AbortSignal.any(signals)});
};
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
export async function loadGeneratedImage(verifiedAccountId:string,assetId:string,anonymous:boolean):Promise<Uint8Array|null>{
 if(!imageHistoryAccessAllowed(process.env,verifiedAccountId,isCoreOwnerId(verifiedAccountId),anonymous))return null;
 try{
  const admin=createAdminClient(boundedReadFetch);
  return await readPrivateImage(verifiedAccountId,assetId,{
   findStored:async(account,id)=>{
    const {data,error}=await admin.from("nexus_image_storage_assets").select("id,user_id,bytes,state").eq("user_id",account).eq("id",id).eq("state","stored").abortSignal(AbortSignal.timeout(5000)).maybeSingle();
    return error?null:data;
   },
   download:async(path)=>{
    const {data,error}=await admin.storage.from(IMAGE_ASSET_BUCKET).download(path);
    return error?null:data;
   }
  });
 }catch{return null;}
}
