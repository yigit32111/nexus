import {generateWithPersistence,type ImagePersistenceOps} from "./image-persistence-flow.ts";
import {deleteImageAsset,type ImageDeleteOps} from "./image-delete-flow.ts";
export type LifecycleProbeOps={
 persistence:ImagePersistenceOps;
 readMatches:(id:string,bytes:Uint8Array)=>Promise<boolean>;
 inventoryMatches:(id:string,bytes:number)=>Promise<boolean>;
 deletion:ImageDeleteOps;
 absent:(id:string)=>Promise<boolean>;
};
/** No model inference. Only the new, server-selected fixture ID is used. */
export async function runImageLifecycleProbe(id:string,bytes:Uint8Array,ops:LifecycleProbeOps){
 let saved=false,read=false,inventory=false,removed=false,quotaReleased=false;
 try{
  const result=await generateWithPersistence(id,ops.persistence,async()=>({ok:true as const,bytes}),new AbortController().signal);
  saved=result.storage==="saved"&&result.assetId===id;
  // Unconfirmed upload/commit must retain the reservation for reconciliation.
  if(saved){
   read=await ops.readMatches(id,bytes);
   inventory=await ops.inventoryMatches(id,bytes.length);
  }
 }catch{/* report incomplete result */}
 finally{
  if(saved){
   try{
    removed=await deleteImageAsset(id,ops.deletion)==="deleted";
    if(removed)quotaReleased=await ops.absent(id);
   }catch{/* preserve uncertainty */}
  }
 }
 return {saved,read,inventory,removed,quotaReleased,passed:saved&&read&&inventory&&removed&&quotaReleased};
}
