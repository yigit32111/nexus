/** Local-only image preparation. No remote conversion or decoder dependency. */
const MIB=1024*1024;
export const MAX_IMAGE_BYTES=5*MIB;
export const MAX_LOCAL_IMAGE_BYTES=20*MIB;
const MAX_PIXELS=48_000_000,MAX_EDGE=8192;
const HEIF_BRANDS=new Set(["heic","heix","hevc","hevx","heim","heis","hevm","hevs","mif1","msf1"]);
type ImageKind="image/jpeg"|"image/png"|"image/webp"|"image/heic";
export function sniffImage(bytes:Uint8Array):ImageKind|null{
 const at=(i:number,s:string)=>i+s.length<=bytes.length&&[...s].every((c,j)=>bytes[i+j]===c.charCodeAt(0));
 if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return "image/jpeg";
 if(bytes.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return "image/png";
 if(at(0,"RIFF")&&at(8,"WEBP"))return "image/webp";
 if(bytes.length>=16&&at(4,"ftyp")){
  const size=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(0);
  if(size>=16&&size<=bytes.length){
   const brand=(i:number)=>String.fromCharCode(...bytes.subarray(i,i+4));
   const major=brand(8);
   if(major==="avif"||major==="avis")return null;
   if(HEIF_BRANDS.has(major))return "image/heic";
  }
 }
 return null;
}
export function isImageCandidate(file:{name:string;type:string}){
 return /^(?:image\/(?:jpeg|png|webp|heic|heif|heic-sequence|heif-sequence))$/i.test(file.type)||
 (!file.type||file.type==="application/octet-stream")&&/\.(?:jpe?g|png|webp|heic|heif)$/i.test(file.name);
}
export function fittedImageSize(width:number,height:number){
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0||width>MAX_EDGE||height>MAX_EDGE||width*height>MAX_PIXELS)throw Error("image_dimensions");
 const scale=Math.min(1,2560/Math.max(width,height));
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
function decodeLocalImage(blob:Blob):Promise<HTMLImageElement>{
 return new Promise((resolve,reject)=>{
  const image=new Image(),url=URL.createObjectURL(blob);
  const timeout=setTimeout(()=>finish(Error("image_decode")),10000);
  function finish(error?:Error){
   clearTimeout(timeout);image.onload=null;image.onerror=null;URL.revokeObjectURL(url);
   if(error){image.removeAttribute("src");reject(error);}else resolve(image);
  }
  image.onload=()=>finish();image.onerror=()=>finish(Error("image_decode"));
  image.src=url;
 });
}
export async function prepareLocalImage(file:File):Promise<File>{
 if(!file.size||file.size>MAX_LOCAL_IMAGE_BYTES)throw Error("image_size");
 const kind=sniffImage(new Uint8Array(await file.slice(0,4096).arrayBuffer()));
 if(!kind)throw Error("image_format");
 const originalType=file.type.toLowerCase();
 const unknown=!originalType||originalType==="application/octet-stream";
 if(!unknown&&kind!==originalType&&!(kind==="image/heic"&&/^image\/hei[cf](?:-sequence)?$/.test(originalType)))throw Error("image_format");
 // Preserve original PNG/WebP/JPEG bytes if already accepted by the API.
 if(kind!=="image/heic"&&file.size<=MAX_IMAGE_BYTES)return kind===file.type?file:new File([file],file.name,{type:kind});
 // Do not silently flatten an oversized transparent PNG/WebP.
 if(kind!=="image/heic"&&kind!=="image/jpeg")throw Error("image_size");
 const image=await decodeLocalImage(new Blob([file],{type:kind}));
 const canvas=document.createElement("canvas");
 try{
  const {width,height}=fittedImageSize(image.naturalWidth,image.naturalHeight);
  canvas.width=width;canvas.height=height;
  const context=canvas.getContext("2d");
  if(!context)throw Error("image_decode");
  context.fillStyle="#ffffff";context.fillRect(0,0,width,height);
  context.drawImage(image,0,0,width,height);
  for(const quality of [.88,.72,.55]){
   const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/jpeg",quality));
   if(blob&&blob.type==="image/jpeg"&&blob.size>0&&blob.size<=MAX_IMAGE_BYTES){
    const name=(file.name.replace(/\.[^.]+$/,"").replace(/[\u0000-\u001f\u007f]/g,"").slice(0,170)||"image")+".jpg";
    return new File([blob],name,{type:"image/jpeg"});
   }
  }
  throw Error("image_size");
 }finally{canvas.width=0;canvas.height=0;image.removeAttribute("src");}
}
