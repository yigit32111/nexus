import "server-only";
import {createAdminClient} from "../../utils/supabase/admin";
import {isCoreOwnerId} from "../core/permissions";
import {IMAGE_ASSET_BUCKET,imageAssetPath} from "./image-assets";
import {parseImageInventory,verifiedObjectAbsent} from "./image-management";
import {SYNTHETIC_STORAGE_JPEG} from "./image-storage-probe-server";
import {runImageLifecycleProbe} from "./image-lifecycle-probe";
const boundedFetch:typeof fetch=(input,init)=>{
 const signals=[AbortSignal.timeout(5000)];
 if(input instanceof Request)signals.push(input.signal);
 if(init?.signal)signals.push(init.signal);
 return fetch(input,{...init,redirect:"error",cache:"no-store",signal:AbortSignal.any(signals)});
};
/** Explicit owner-only diagnostic. Never accepts an asset ID, user ID, or image from the request. */
export async function probeImageLifecycle(ownerId:string){
 if(!isCoreOwnerId(ownerId))throw Error("unauthorized");
 const id=crypto.randomUUID(),path=imageAssetPath(ownerId,id);
 if(!path)throw Error("invalid_owner");
 const admin=createAdminClient(boundedFetch),store=admin.storage.from(IMAGE_ASSET_BUCKET);
 const split=path.lastIndexOf("/"),folder=path.slice(0,split),filename=path.slice(split+1);
 const rpc=async(name:string,extra:Record<string,unknown>={})=>{
  const {data,error}=await admin.rpc(name,{p_user:ownerId,p_asset:id,...extra});
  if(error)throw Error("lifecycle_unavailable");
  return data===true;
 };
 const objectAbsent=async()=>{
  const {data,error}=await store.list(folder,{limit:100,search:filename});
  return !error&&verifiedObjectAbsent(data,filename);
 };
 return runImageLifecycleProbe(id,Uint8Array.from(SYNTHETIC_STORAGE_JPEG),{
  persistence:{
   reserve:(_,bytes)=>rpc("nexus_image_storage_reserve",{p_bytes:bytes}),
   upload:async(_,bytes)=>!(await store.upload(path,Uint8Array.from(bytes),{contentType:"image/jpeg",upsert:false,cacheControl:"0"})).error,
   commit:(_,bytes)=>rpc("nexus_image_storage_commit",{p_bytes:bytes}),
   releaseUnused:()=>rpc("nexus_image_storage_release_unused")
  },
  readMatches:async(_,bytes)=>{
   const {data:record,error}=await admin.from("nexus_image_storage_assets").select("bytes,state").eq("user_id",ownerId).eq("id",id).eq("state","stored").maybeSingle();
   if(error||!record||record.bytes!==bytes.length)return false;
   const {data,error:downloadError}=await store.download(path);
   return !downloadError&&!!data&&data.size===bytes.length&&Buffer.from(await data.arrayBuffer()).equals(Buffer.from(bytes));
  },
  inventoryMatches:async(_,bytes)=>{
   const {data,error}=await admin.rpc("nexus_image_storage_inventory",{p_user:ownerId});
   return !error&&!!parseImageInventory(data)?.some(a=>a.assetId===id&&a.state==="stored"&&a.bytes===bytes&&a.complete&&a.references===0);
  },
  deletion:{
   claim:()=>rpc("nexus_image_storage_claim_delete"),
   removeAndVerifyAbsent:async()=>{
    const {error}=await store.remove([path]);
    return !error&&await objectAbsent();
   },
   finish:()=>rpc("nexus_image_storage_finish_delete")
  },
  absent:async()=>{
   const {data,error}=await admin.from("nexus_image_storage_assets").select("id").eq("user_id",ownerId).eq("id",id).maybeSingle();
   return !error&&!data&&await objectAbsent();
  }
 });
}
