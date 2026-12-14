"use client";
import {useState} from "react";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {learningKey,readLearningHistory,upsertLearningRecord,type LearningKind} from "../lib/workspace/learning-memory";

export function LearningSave({account,id,kind,done,total,minutes=0}:{account:string;id:string;kind:LearningKind;done:number;total:number;minutes?:number}){
 const {language}=useInterfaceLanguage(),en=language==="en";
 const [topic,setTopic]=useState(""),[status,setStatus]=useState("");
 function save(){
  try{
   const key=learningKey(account);
   const previous=readLearningHistory(localStorage.getItem(key));
   const next=upsertLearningRecord(previous,{id,kind,topic,at:Date.now(),done,total,minutes});
   localStorage.setItem(key,JSON.stringify(next));
   window.dispatchEvent(new Event("nexus-learning-change"));
   setStatus(en?"Saved on this device.":"Bu cihazda kaydedildi.");
  }catch{setStatus(en?"Could not save progress.":"İlerleme kaydedilemedi.")}
 }
 return <div>
  <p>{en?"Optional: save only the topic and result to your local learning history. Do not enter personal information. No notes or document content are stored.":"İstersen yalnızca konu ve sonucu cihazdaki öğrenme geçmişine kaydet. Kişisel bilgi yazma. Notlar ve belge içeriği saklanmaz."}</p>
  <label>{en?"Subject / topic":"Ders / konu"}<input value={topic} maxLength={100} onChange={e=>{setTopic(e.target.value);setStatus("")}}/></label>
  <button type="button" disabled={!id||!topic.trim()||total<1} onClick={save}>{en?"Save progress":"İlerlemeyi kaydet"}</button>{status&&<p role="status">{status}</p>}
 </div>
}
