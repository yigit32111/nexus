import "server-only";
import {createAdminClient} from "../../utils/supabase/admin";
import {isCoreOwnerId} from "../core/permissions";
import {IMAGE_ASSET_BUCKET,MAX_STORED_IMAGE_BYTES} from "./image-assets";
import {runStorageProbe,storageDiagnosticPath} from "./image-storage-probe";
export const SYNTHETIC_STORAGE_JPEG=Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/ALkAH//Z","base64");
const boundedFetch:typeof fetch=(input,init)=>{
 const signals=[AbortSignal.timeout(5000)];
 if(input instanceof Request)signals.push(input.signal);
 if(init?.signal)signals.push(init.signal);
 return fetch(input,{...init,redirect:"error",cache:"no-store",signal:AbortSignal.any(signals)});
};
/** Intentionally independent of storage write flags. Only synthetic diagnostic objects are touched. */
export async function probePrivateImageStorage(verifiedOwnerId:string){
 if(!isCoreOwnerId(verifiedOwnerId))return {passed:false,configured:false};
 const base=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const publishable=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 const path=storageDiagnosticPath(verifiedOwnerId,crypto.randomUUID());
 if(!base||!publishable||!path)return {passed:false,configured:false};
 const admin=createAdminClient(boundedFetch);
 const {data:bucket,error}=await admin.storage.getBucket(IMAGE_ASSET_BUCKET);
 if(error||!bucket||bucket.public||bucket.file_size_limit!==MAX_STORED_IMAGE_BYTES||!bucket.allowed_mime_types?.includes("image/jpeg"))return {passed:false,configured:false};
 const store=admin.storage.from(IMAGE_ASSET_BUCKET);
 const split=path.lastIndexOf("/"),folder=path.slice(0,split),filename=path.slice(split+1);
 const result=await runStorageProbe({
  upload:async()=>!(await store.upload(path,Uint8Array.from(SYNTHETIC_STORAGE_JPEG),{contentType:"image/jpeg",upsert:false,cacheControl:"0"})).error,
  downloadMatches:async()=>{
   const {data,error}=await store.download(path);
   return !error&&!!data&&data.size===SYNTHETIC_STORAGE_JPEG.length&&Buffer.from(await data.arrayBuffer()).equals(SYNTHETIC_STORAGE_JPEG);
  },
  anonymousDenied:async()=>{
   const url=base.replace(/\/+$/,"")+"/storage/v1/object/public/"+IMAGE_ASSET_BUCKET+"/"+path;
   const response=await boundedFetch(url,{headers:{apikey:publishable}});
   void response.body?.cancel().catch(()=>{});
   return [400,401,403,404].includes(response.status);
  },
  remove:async()=>{
   const {error}=await store.remove([path]);
   if(error)return false;
   const {data,error:listError}=await store.list(folder,{limit:10,search:filename});
   return !listError&&Array.isArray(data)&&!data.some(item=>item.name===filename);
  }
 });
 return {configured:true,...result};
}
