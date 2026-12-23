"use client";
import {useRef,type Dispatch,type RefObject,type SetStateAction} from "react";
import type {ModelInfo,UploadAttachment} from "../../types/nexus";
import {ALLOWED_TYPES,MAX_FILES,fileToDataUrl} from "../nexus-utils";
import {canRestoreAttachmentDraft} from "./attachment-draft";
import {isImageCandidate,prepareLocalImage} from "./local-image-input";
import {isClipFile,extractClipSheet} from "./clip-frames";
import {nativeClipCandidate,MAX_NATIVE_CLIP_BYTES} from "../core/clip-input";

type FileInputOptions={
 onAttached:()=>void;
 userId:string;activeChat:{id:string}|null;busy:boolean;files:UploadAttachment[];
 models:ModelInfo[];effectiveModelId:string;
 attachmentTargetRef:RefObject<{account:string;chat:string}>;attachmentEpochRef:RefObject<number>;
 canvasAccountRef:RefObject<string>;removedIds:RefObject<Set<string>>;
 setNotice:(message:string)=>void;setFiles:Dispatch<SetStateAction<UploadAttachment[]>>;
};
export function useFileInput({userId,activeChat,busy,files,models,effectiveModelId,attachmentTargetRef,
 attachmentEpochRef,canvasAccountRef,removedIds,setNotice:notify,setFiles,onAttached}:FileInputOptions){
  const attachmentReadRef=useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  async function handleFiles(list: FileList | null) {
    if (!list?.length || attachmentReadRef.current || !userId || !activeChat || busy) return;
    const chosen = Array.from(list);
    if (files.length + chosen.length > MAX_FILES) {
      notify(`Bir mesajda en fazla ${MAX_FILES} dosya ekleyebilirsin.`);
      return;
    }
    const added: UploadAttachment[] = [];
    const target={account:userId,chat:activeChat.id,epoch:attachmentEpochRef.current};
    const stillCurrent=()=>canRestoreAttachmentDraft(target,{...attachmentTargetRef.current,epoch:attachmentEpochRef.current},canvasAccountRef.current,removedIds.current.has(target.chat));
    const setNotice=(value:string)=>{if(stillCurrent())notify(value);};
    attachmentReadRef.current=true;
    let errorNotice="";
    try {
    for (const file of chosen) {
      if(!stillCurrent())return;
      if(isClipFile(file)){
        setNotice("Video kareleri cihazında hazırlanıyor; ses analiz edilmeyecek.");
        try{
          const sampled=await extractClipSheet(file);
          if(!stillCurrent())return;
          const nativeType=file.type==="video/mp4"||file.type==="video/webm"?file.type:/\.mp4$/i.test(file.name)?"video/mp4":"video/webm";
          const native=chosen.length===1&&!files.length&&file.size<=MAX_NATIVE_CLIP_BYTES&&nativeClipCandidate(models,effectiveModelId)&&window.confirm("Videonun tamamı (ses içerebilir) OpenRouter ve seçilen ücretsiz modele gönderilecek. Tam video analizi istiyor musun? İptal edersen yalnızca dört örnek kare gönderilir.");
          if(native){
            const normalized=new File([file],file.name,{type:nativeType});
            added.push({name:file.name.replace(/[\u0000-\u001f\u007f]/g,"").slice(0,180),type:nativeType,size:file.size,dataUrl:await fileToDataUrl(normalized)});
          }else added.push(sampled);
        }catch{errorNotice="Video okunamadı. 60 saniye ve 50 MB altında, tarayıcının desteklediği bir MP4 veya WebM dene.";}
        continue;
      }
      if(isImageCandidate(file)){
        try{
          const prepared=await prepareLocalImage(file);
          if(!stillCurrent())return;
          added.push({name:prepared.name,type:prepared.type,size:prepared.size,dataUrl:await fileToDataUrl(prepared)});
        }catch(error){
          const code=error instanceof Error?error.message:"";
          errorNotice=code==="image_size"?"Görsel boyutu sınırı aşıldı. JPEG, PNG veya WebP olarak 5 MB altında bir dosya seç.":code==="image_dimensions"?"Görsel çözünürlüğü çok büyük. Daha küçük bir kopyasını seç.":"Görsel bu tarayıcıda okunamadı. HEIC/HEIF ise Fotoğraflar uygulamasından JPEG veya PNG olarak dışa aktar ya da ekran görüntüsünü ekle.";
        }
        continue;
      }
      // Browsers can report CSV as text/plain, an Excel MIME type or no MIME.
      const csv = /\.csv$/i.test(file.name) && ["", "text/plain", "text/csv", "application/vnd.ms-excel", "application/octet-stream"].includes(file.type);
      const docx = /\.docx$/i.test(file.name) && ["", "application/octet-stream", "application/zip", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"].includes(file.type);
      const xlsx = /\.xlsx$/i.test(file.name) && ["", "application/octet-stream", "application/zip", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"].includes(file.type);
      const pptx = /\.pptx$/i.test(file.name) && ["", "application/octet-stream", "application/zip", "application/vnd.ms-powerpoint", "application/vnd.openxmlformats-officedocument.presentationml.presentation"].includes(file.type);
      const type = csv ? "text/csv" : docx ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : xlsx ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : pptx ? "application/vnd.openxmlformats-officedocument.presentationml.presentation" : file.type;
      if (!ALLOWED_TYPES.includes(type)) {
        setNotice(`${file.name}: Bu dosya türü desteklenmiyor.`);
        continue;
      }
      const image = type.startsWith("image/");
      const limit = image ? 5 : type === "application/pdf" ? 8 : 2;
      if (file.size > limit * 1024 * 1024) {
        setNotice(`${file.name}: En fazla ${limit} MB olabilir.`);
        continue;
      }
      try {
        added.push({
          name: file.name,
          type,
          size: file.size,
          dataUrl: await fileToDataUrl(type === file.type ? file : new File([file], file.name, {type})),
        });
      } catch {
        setNotice(`${file.name}: Dosya okunamadı.`);
      }
    }
    if(stillCurrent()){
      if(added.length){setFiles(prev=>[...prev,...added].slice(0,MAX_FILES));onAttached();}
      if(errorNotice)setNotice(errorNotice);
      else if(added.some(f=>f.type.startsWith("video/")))setNotice("Tam video hazır. Gönderdiğinde yalnızca uygun ücretsiz modele iletilir.");
      else if(added.some(f=>f.name.endsWith(" [4 video karesi].jpg")))setNotice("4 video karesi hazır. Ses ve kareler arasındaki olaylar analiz edilmez.");
      else if(added.length)setNotice("");
    }
    }finally{attachmentReadRef.current=false;if(fileRef.current)fileRef.current.value="";}
  }
  return {handleFiles,fileRef,attachmentReadRef};
}
