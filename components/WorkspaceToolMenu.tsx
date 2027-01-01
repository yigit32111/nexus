"use client";
import Link from "next/link";
import {ImageIcon} from "lucide-react";
import {useInterfaceLanguage} from "./InterfaceLanguage";

// Keep the separately entitled image action without a workspace launcher.
export function WorkspaceImageAction({imageEnabled,onGenerateImage,imageReservation}:{
 imageEnabled:boolean;onGenerateImage?:()=>void;imageReservation?:string;
}){
 const {t,language}=useInterfaceLanguage();
 const price=imageReservation===""?"OpenRouter":(imageReservation??"$0.25");
 return imageEnabled&&<Link href="/studio/images" prefetch={false}
   onClick={e=>{if(onGenerateImage){e.preventDefault();onGenerateImage();}}}>
   <ImageIcon size={16}/>{t("Görsel üret")}
   {onGenerateImage&&<small>{language==="en"?"May be saved in private history. Reservation":"Özel geçmişe kaydedilebilir. Rezerv"} · {price}</small>}
 </Link>;
}
