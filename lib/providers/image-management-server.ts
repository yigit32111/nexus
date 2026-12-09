import "server-only";
import {createAdminClient} from "../../utils/supabase/admin";
import {isCoreOwnerId} from "../core/permissions";
import {IMAGE_ASSET_BUCKET,imageAssetPath} from "./image-assets";
import {deleteImageAsset,type ImageDeleteResult} from "./image-delete-flow";
import {imageDeletionEnabled,parseImageInventory,verifiedObjectAbsent} from "./image-management";
const boundedFetch:typeof fetch=(input,init)=>{
 const signals=[AbortSignal.timeout(5000)];
 if(input instanceof Request)signals.push(input.signal);
 if(init?.signal)signals.push(init.signal);
 return fetch(input,{...init,redirect:"error",cache:"no-store",signal:AbortSignal.any(signals)});
};
export async function ownerImageInventory(ownerId:string){
 if(!isCoreOwnerId(ownerId))return null;
 const {data,error}=await createAdminClient(boundedFetch).rpc("nexus_image_storage_inventory",{p_user:ownerId});
 return error?null:parseImageInventory(data);
}
export async function removeOwnerImage(ownerId:string,assetId:string):Promise<ImageDeleteResult>{
 if(!isCoreOwnerId(ownerId)||!imageDeletionEnabled(process.env))return "denied";
 const path=imageAssetPath(ownerId,assetId);
 if(!path)return "denied";
 const admin=createAdminClient(boundedFetch),store=admin.storage.from(IMAGE_ASSET_BUCKET);
 const split=path.lastIndexOf("/"),folder=path.slice(0,split),filename=path.slice(split+1);
 const rpc=async(name:string,id:string)=>{
  const {data,error}=await admin.rpc(name,{p_user:ownerId,p_asset:id});
  if(error)throw Error("image_management_unavailable");
  return data===true;
 };
 return deleteImageAsset(assetId,{
  claim:id=>rpc("nexus_image_storage_claim_delete",id),
  removeAndVerifyAbsent:async()=>{
   const {error}=await store.remove([path]);
   if(error)return false;
   const {data,error:listError}=await store.list(folder,{limit:100,search:filename});
   return !listError&&verifiedObjectAbsent(data,filename);
  },
  finish:id=>rpc("nexus_image_storage_finish_delete",id)
 });
}
