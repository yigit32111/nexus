import {imageAssetId,MAX_STORED_IMAGE_BYTES,validStoredImage} from "./image-assets.ts";
export type ImagePersistenceOps={
 reserve:(id:string,bytes:number)=>Promise<boolean>;
 upload:(id:string,bytes:Uint8Array)=>Promise<boolean>;
 commit:(id:string,bytes:number)=>Promise<boolean>;
 releaseUnused:(id:string)=>Promise<boolean>;
};
export type ImageGenerationResult={ok:true;bytes:Uint8Array}|{ok:false};
export type PersistenceResult<T>={result:T;assetId?:string;storage:"disabled"|"unavailable"|"saved"|"unresolved"};
/** Storage failure never retries a charged generation. Ambiguous uploads retain their hold. */
export async function generateWithPersistence<T extends ImageGenerationResult>(
 assetId:string|undefined,ops:ImagePersistenceOps|undefined,generate:()=>Promise<T>,signal:AbortSignal
):Promise<PersistenceResult<T>>{
 const id=imageAssetId(assetId);
 let reserved=false,uploadAttempted=false;
 if(id&&ops&&!signal.aborted){
  try{reserved=await ops.reserve(id,MAX_STORED_IMAGE_BYTES);}catch{/* unknown reservation stays for reconciliation */}
 }
 const releaseUnused=async()=>{
  if(reserved&&!uploadAttempted&&id&&ops){try{await ops.releaseUnused(id);}catch{/* retain hold */}}
 };
 let result:T;
 try{
  signal.throwIfAborted();
  result=await generate();
 }catch(error){await releaseUnused();throw error;}
 if(!id||!ops||!reserved)return {result,storage:ops?"unavailable":"disabled"};
 if(!result.ok||signal.aborted||!validStoredImage(result.bytes)){
  await releaseUnused();
  return {result,storage:"unavailable"};
 }
 try{
  uploadAttempted=true;
  if(!await ops.upload(id,result.bytes))return {result,storage:"unresolved"};
  if(!await ops.commit(id,result.bytes.length))return {result,storage:"unresolved"};
  return {result,assetId:id,storage:"saved"};
 }catch{return {result,storage:"unresolved"};}
}
