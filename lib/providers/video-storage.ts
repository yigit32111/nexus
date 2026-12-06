import "server-only";
import {createAdminClient} from "../../utils/supabase/admin";
import {VIDEO_BUCKET,MAX_VIDEO_ASSET_BYTES,videoStorageAllowed,videoAssetId,persistPrivateVideo,readOwnedVideo,ownedStoredVideo} from "./video-assets";
const boundedFetch:typeof fetch=(input,init)=>{
 const signals=[AbortSignal.timeout(30000)];
 if(input instanceof Request)signals.push(input.signal);
 if(init?.signal)signals.push(init.signal);
 return fetch(input,{...init,redirect:"error",cache:"no-store",signal:AbortSignal.any(signals)});
};
/** Only trusted generation code may call this after verifying owner and billing. */
export async function storeGeneratedVideo(verifiedOwner:string,id:string,bytes:Uint8Array,anonymous:boolean){
 if(!videoStorageAllowed(process.env,verifiedOwner,anonymous)||!videoAssetId(id))return "denied";
 const admin=createAdminClient(boundedFetch);
 const rpc=async(name:string,asset:string,size:number)=>{
  const {data,error}=await admin.rpc(name,{p_user:verifiedOwner,p_asset:asset,p_bytes:size});
  if(error)throw Error("VIDEO_STORAGE");
  return data===true;
 };
 return persistPrivateVideo(verifiedOwner,id,bytes,{
  reserve:(asset,size)=>rpc("nexus_video_storage_reserve",asset,size),
  commit:(asset,size)=>rpc("nexus_video_storage_commit",asset,size),
  upload:async(path,body)=>{
   const {error}=await admin.storage.from(VIDEO_BUCKET).upload(path,Uint8Array.from(body),{contentType:"video/mp4",cacheControl:"0",upsert:false});
   return !error;
  }
 });
}
export async function listPrivateVideos(owner:string,anonymous:boolean){
 if(!videoStorageAllowed(process.env,owner,anonymous))return null;
 try{
  const {data,error}=await createAdminClient(boundedFetch).from("nexus_video_storage_assets").select("id,user_id,state,bytes,created_at").eq("user_id",owner).eq("state","stored").order("created_at",{ascending:false}).limit(10);
  if(error||!data)return null;
  return data.filter(r=>ownedStoredVideo(owner,r.id,r)).map(r=>({id:r.id,bytes:r.bytes,createdAt:r.created_at,url:"/api/video/assets/"+r.id}));
 }catch{return null;}
}
export async function loadPrivateVideo(owner:string,id:string,anonymous:boolean){
 if(!videoStorageAllowed(process.env,owner,anonymous))return null;
 try{
  const admin=createAdminClient(boundedFetch);
  return await readOwnedVideo(owner,id,{
   find:async(user,asset)=>{
    const {data,error}=await admin.from("nexus_video_storage_assets").select("id,user_id,state,bytes").eq("user_id",user).eq("id",asset).eq("state","stored").maybeSingle();
    return error?null:data;
   },
   download:async(path)=>{
    const {data,error}=await admin.storage.from(VIDEO_BUCKET).download(path);
    return error||!data||data.size>MAX_VIDEO_ASSET_BYTES?null:new Uint8Array(await data.arrayBuffer());
   }
  });
 }catch{return null;}
}
