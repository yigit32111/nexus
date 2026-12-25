"use client";
import {imageAssetId} from "../providers/image-assets";
import {imageErrorMessage} from "../providers/image-errors";
import {chatImageSize} from "./image-prompt";
import {useEffect, useRef, useState} from "react";
import {Chat, UploadAttachment} from "../../types/nexus";
import {uid} from "../nexus-utils";
import {titleForTurn} from "./chat-title";
import type {RefObject} from "react";
import type {WorkspaceSession} from "./use-workspace-session";

export function useImagePreviews() {
  const imagePreviewsRef=useRef<{accountId:string;chatId:string;messageId:string;url:string}[]>([]);
  const [imagePreviews,setImagePreviews]=useState<typeof imagePreviewsRef.current>([]);
  function releasePreviews(chatId?:string){
    imagePreviewsRef.current=imagePreviewsRef.current.filter(preview=>{
      if(chatId!==undefined&&preview.chatId!==chatId)return true;
      URL.revokeObjectURL(preview.url);
      return false;
    });
    setImagePreviews(imagePreviewsRef.current);
  }
  useEffect(()=>()=>{for(const preview of imagePreviewsRef.current)URL.revokeObjectURL(preview.url);imagePreviewsRef.current=[];},[]);
  return {imagePreviewsRef, imagePreviews, setImagePreviews, releasePreviews};
}

type ImageToolOptions = {
  session: Pick<WorkspaceSession, "userId" | "prefsLoaded" | "imageStudioAccountId" | "canvasAccountRef" | "history">;
  previews: ReturnType<typeof useImagePreviews>;
  activeChat: Chat | null;
  busy: boolean;
  files: UploadAttachment[];
  abortRef: RefObject<AbortController | null>;
  setBusy: (value: boolean) => void;
  setStreamingMessageId: (id: string | null) => void;
  setNotice: (message: string) => void;
};

export function createImageTool({session, previews, activeChat, busy, files, abortRef,
  setBusy, setStreamingMessageId, setNotice}: ImageToolOptions) {
  const {userId, prefsLoaded, imageStudioAccountId, canvasAccountRef, history} = session;
  const {composer, removedIds, updateChat, patchMessages} = history;
  const {editingMessageId} = composer;
  const {imagePreviewsRef, setImagePreviews} = previews;

  return async function generateChatImage(prompt:string,userText:string,existing?:{targetChatId:string;assistantId:string;controller:AbortController}){
    if(!userId||!activeChat||(!existing&&(busy||abortRef.current)))return;
    if(existing&&(existing.controller.signal.aborted||abortRef.current!==existing.controller||canvasAccountRef.current!==userId||removedIds.current.has(existing.targetChatId)))return;
    const refuse=(message:string)=>{
      if(existing)updateChat(existing.targetChatId,c=>({...c,updatedAt:Date.now(),messages:c.messages.map(m=>m.id===existing.assistantId?{...m,content:message}:m)}));
      else setNotice(message);
    };
    if(!prefsLoaded){refuse("Ayarlar yüklenmeden görsel oluşturulamaz.");return;}
    if(imageStudioAccountId!==userId){refuse("Bu hesapta görsel oluşturma erişimi etkin değil.");return;}
    if(!prompt.trim())return;
    if(prompt.length>800){refuse("Görsel açıklaması en fazla 800 karakter olabilir.");return;}
    if(files.length||editingMessageId){refuse("Yeni görsel oluşturmak için dosyaları kaldır ve mesaj düzenlemesini bitir.");return;}
    const targetChatId=existing?.targetChatId??activeChat.id,accountId=userId,assistantId=existing?.assistantId??uid();
    const controller=existing?.controller??new AbortController();
    abortRef.current=controller;
    setBusy(true);setStreamingMessageId(assistantId);setNotice("");
    if(existing)updateChat(targetChatId,c=>({...c,messages:c.messages.map(m=>m.id===assistantId?{...m,content:"Görsel oluşturuluyor…"}:m)}));
    else{
      composer.consume();
      patchMessages(targetChatId,[...activeChat.messages,
        {id:uid(),role:"user",content:userText,createdAt:Date.now()},
        {id:assistantId,role:"assistant",content:"Görsel oluşturuluyor…",createdAt:Date.now()}]);
    }
    function finish(content:string,assetId?:string){
      updateChat(targetChatId,c=>({...c,title:titleForTurn(c.title,prompt),updatedAt:Date.now(),
        messages:c.messages.map(m=>m.id===assistantId?{...m,content,imageAssetId:assetId}:m)}));
    }
    try{
      const response=await fetch("/api/image/generate",{method:"POST",headers:{"Content-Type":"application/json","X-Nexus-Persist-Image":"true","X-Nexus-Image-Account":accountId},
        body:JSON.stringify({prompt,size:chatImageSize(prompt)}),cache:"no-store",signal:controller.signal});
      if(!response.ok){
        const body=await response.json().catch(()=>null);
        const code=body?.error;
        const message=imageErrorMessage(code,response.status);
        if(!controller.signal.aborted)finish(message);
        return;
      }
      if(response.headers.get("content-type")!=="image/jpeg")throw Error("invalid_response");
      const blob=await response.blob();
      if(!blob.size||blob.size>7*1024*1024)throw Error("invalid_response");
      if(controller.signal.aborted||removedIds.current.has(targetChatId))return;
      const url=URL.createObjectURL(blob);
      const next=[...imagePreviewsRef.current,{accountId,chatId:targetChatId,messageId:assistantId,url}];
      while(next.length>6){const old=next.shift();if(old)URL.revokeObjectURL(old.url);}
      imagePreviewsRef.current=next;setImagePreviews(next);
      const assetId=imageAssetId(response.headers.get("X-Nexus-Image-Asset"));
      const storage=response.headers.get("X-Nexus-Image-Storage");
      const previewNotice=storage==="unresolved"
        ?"Görsel oluşturuldu. Kalıcı kayıt doğrulanamadı. Bu kopyayı indirebilirsin."
        :storage==="unavailable"?"Görsel oluşturuldu. Kalıcı kayıt kullanılamıyor. Bu kopyayı indirebilirsin."
        :"Görsel oluşturuldu. Bu oturumda görüntülenebilir; saklamak için indir.";
      finish(assetId?"Görsel oluşturuldu ve kaydedildi.":previewNotice,assetId);
    }catch(error){
      if(!controller.signal.aborted)finish(imageErrorMessage(error instanceof Error&&error.message==="invalid_response"?"invalid_response":undefined,0));
    }finally{
      if(controller.signal.aborted&&!removedIds.current.has(targetChatId))finish("Görsel oluşturma durduruldu.");
      if(abortRef.current===controller){abortRef.current=null;setBusy(false);setStreamingMessageId(null);}
    }
  };
}
