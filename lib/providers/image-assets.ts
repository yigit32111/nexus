import {alpha4CanaryAccountAllowed} from "../core/alpha4-canary.ts";
/** Private generated-image object identifiers; no arbitrary paths or public URLs. */
export const IMAGE_ASSET_BUCKET="nexus-private-images";
export const MAX_STORED_IMAGE_BYTES=7*1024*1024;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function imageAssetId(value:unknown):string|undefined{
 return typeof value==="string"&&UUID.test(value)?value.toLowerCase():undefined;
}
export function imageAssetPath(account:unknown,asset:unknown):string|null{
 const owner=imageAssetId(account),id=imageAssetId(asset);
 return owner&&id?owner+"/"+id+".jpg":null;
}
export function imageAssetUrl(asset:unknown):string|undefined{
 const id=imageAssetId(asset);
 return id?"/api/image/assets/"+id:undefined;
}
export function validStoredImage(bytes:Uint8Array):boolean{
 return bytes.length>=5&&bytes.length<=MAX_STORED_IMAGE_BYTES&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes.at(-2)===255&&bytes.at(-1)===217;
}
export function imageStorageEnabled(env:Record<string,string|undefined>){
 return env.NEXUS_IMAGE_STORAGE_ENABLED==="true";
}

/** Reading previously saved images is not the right to generate images. */
export function imageHistoryAccessAllowed(env:Record<string,string|undefined>,verifiedId:unknown,owner:boolean,anonymous:boolean){
 return imageStorageEnabled(env)&&Boolean(imageAssetId(verifiedId))&&!anonymous&&(owner||env.NEXUS_IMAGE_STORAGE_ALL_USERS_READ_ENABLED==="true"||alpha4CanaryAccountAllowed(env,verifiedId));
}
/** A stale chat must never request a write or provider charge for a different account. */
export function matchesImageAccount(verifiedId:string,expected:unknown){
 return Boolean(imageAssetId(verifiedId))&&typeof expected==="string"&&expected===verifiedId;
}
