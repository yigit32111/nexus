import {imageAssetId,MAX_STORED_IMAGE_BYTES} from "./image-assets.ts";
/** Proposed conservative owner-only limits. Not a distributed reservation mechanism.
 * A future database transaction must lock the account and apply the reservation atomically.
 */
export const IMAGE_STORAGE_LIMITS={bytes:100*1024*1024,objects:50} as const;
export type StorageUsage={bytes:number;objects:number;reservedBytes:number;reservedObjects:number;complete:boolean};
const nonnegative=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
export function canReserveImageStorage(usage:StorageUsage,requestedBytes=MAX_STORED_IMAGE_BYTES){
 if(usage.complete!==true||!nonnegative(requestedBytes)||requestedBytes===0||requestedBytes>MAX_STORED_IMAGE_BYTES)return false;
 if(![usage.bytes,usage.objects,usage.reservedBytes,usage.reservedObjects].every(nonnegative))return false;
 return usage.bytes+usage.reservedBytes+requestedBytes<=IMAGE_STORAGE_LIMITS.bytes
  &&usage.objects+usage.reservedObjects+1<=IMAGE_STORAGE_LIMITS.objects;
}
export type AssetLifecycle="reserved"|"stored"|"orphaned"|"deleting";
export type AssetRecord={id:string;ownerId:string;state:AssetLifecycle;orphanedAt?:number};
export type ReferenceSnapshot={ownerId:string;complete:boolean;assetIds:readonly unknown[]};
export const ORPHAN_GRACE_MS=24*60*60*1000;
/** Advisory cleanup candidate only. Never delete without an atomic claim and a fresh reference check.
 * Include all chats, forks and archived chats in the owner-scoped reference snapshot.
 */
export function isOrphanCleanupCandidate(asset:AssetRecord,snapshot:ReferenceSnapshot,now:number){
 const owner=imageAssetId(asset.ownerId),id=imageAssetId(asset.id);
 if(!owner||!id||imageAssetId(snapshot.ownerId)!==owner||snapshot.complete!==true||asset.state!=="orphaned")return false;
 if(!nonnegative(now)||!nonnegative(asset.orphanedAt)||now-asset.orphanedAt<ORPHAN_GRACE_MS)return false;
 if(!Array.isArray(snapshot.assetIds)||snapshot.assetIds.some(v=>!imageAssetId(v)))return false;
 return !snapshot.assetIds.some(v=>imageAssetId(v)===id);
}
