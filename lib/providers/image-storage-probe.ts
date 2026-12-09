import {imageAssetId} from "./image-assets.ts";
/** Dedicated diagnostic namespace; never accepts an existing asset or caller path. */
export function storageDiagnosticPath(ownerId:unknown,probeId:unknown):string|null{
 const owner=imageAssetId(ownerId),id=imageAssetId(probeId);
 return owner&&id?owner+"/_diagnostics/"+id+".jpg":null;
}
export type StorageProbeOps={
 upload:()=>Promise<boolean>;
 downloadMatches:()=>Promise<boolean>;
 anonymousDenied:()=>Promise<boolean>;
 remove:()=>Promise<boolean>;
};
export type StorageProbeResult={
 upload:boolean;download:boolean;anonymousDenied:boolean;cleanup:boolean;
 passed:boolean;
};
/** A single synthetic object, no inference and no user-generated data. Always attempt cleanup. */
export async function runStorageProbe(ops:StorageProbeOps):Promise<StorageProbeResult>{
 let upload=false,download=false,anonymousDenied=false,cleanup=false;
 try{
  upload=await ops.upload();
  if(upload){
   download=await ops.downloadMatches();
   anonymousDenied=await ops.anonymousDenied();
  }
 }catch{/* report incomplete probe, without raw provider responses */}
 finally{try{cleanup=await ops.remove();}catch{/* explicit cleanup failure */}}
 return {upload,download,anonymousDenied,cleanup,passed:upload&&download&&anonymousDenied&&cleanup};
}
