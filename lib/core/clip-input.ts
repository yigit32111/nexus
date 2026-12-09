/** Native clip input is intentionally limited to zero-price chat models. */
export const MAX_NATIVE_CLIP_BYTES=2*1024*1024;
export type NativeClipPart={type:"video_url";video_url:{url:string}};
export function nativeClipCandidate(models:readonly {id:string;free?:boolean;nativeVideo?:boolean;available?:boolean}[],requested:string):boolean{
 return models.some(m=>m.free===true&&m.nativeVideo===true&&m.available!==false&&(requested==="auto"||requested===m.id));
}
/** Accept only bounded inline bytes, never an external URL. Header checks are not full media decoding. */
export function parseNativeClip(type:string,encoded:string,bytes:Uint8Array):NativeClipPart|null{
 if(bytes.length<12||bytes.length>MAX_NATIVE_CLIP_BYTES||encoded.length>Math.ceil(MAX_NATIVE_CLIP_BYTES/3)*4||encoded.length%4!==0||! /^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return null;
 if(type==="video/mp4"){
  if(String.fromCharCode(...bytes.subarray(4,8))!=="ftyp")return null;
 }else if(type==="video/webm"){
  if(bytes[0]!==0x1a||bytes[1]!==0x45||bytes[2]!==0xdf||bytes[3]!==0xa3)return null;
 }else return null;
 return {type:"video_url",video_url:{url:"data:"+type+";base64,"+encoded}};
}
