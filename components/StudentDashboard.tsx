"use client";
import {useCallback,useSyncExternalStore} from "react";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {learningKey,readLearningHistory,summarizeLearning} from "../lib/workspace/learning-memory";
import type {WorkspaceTool} from "./WorkspaceToolCatalog";
import s from "./StudentDashboard.module.css";
const empty="[]";
function subscribe(listener:()=>void){window.addEventListener("storage",listener);window.addEventListener("nexus-learning-change",listener);return()=>{window.removeEventListener("storage",listener);window.removeEventListener("nexus-learning-change",listener)}}
export function StudentDashboard({account,openTool}:{account:string;openTool:(tool:WorkspaceTool)=>void}){
 const {language}=useInterfaceLanguage(),en=language==="en",l=(tr:string,eng:string)=>en?eng:tr;
 const getSnapshot=useCallback(()=>{try{return localStorage.getItem(learningKey(account))??empty}catch{return empty}},[account]);
 const raw=useSyncExternalStore(subscribe,getSnapshot,()=>empty);
 const records=readLearningHistory(raw),stats=summarizeLearning(records);
 const percent=stats.quizTotal?Math.round(stats.quizCorrect/stats.quizTotal*100):null;
 function remove(id?:string){
  if(!window.confirm(id?l("Bu kayıt silinsin mi?","Delete this record?"):l("Bu cihazdaki tüm öğrenme geçmişin silinsin mi?","Delete all learning history on this device?")))return;
  try{
   const key=learningKey(account);
   if(id)localStorage.setItem(key,JSON.stringify(readLearningHistory(localStorage.getItem(key)).filter(x=>x.id!==id)));
   else localStorage.removeItem(key);
   window.dispatchEvent(new Event("nexus-learning-change"));
  }catch{window.alert(l("Kayıt silinemedi.","Could not delete record."))}
 }
 return <section className={"nx-tool-card "+s.dashboard}>
  <h2>{l("Öğrenci kontrol paneli","Student dashboard")}</h2>
  <p>{l("Yalnızca kendi isteğinle kaydettiğin sonuçlar. Bu cihazdaki hesabına ayrılmış tarayıcı depolamasında tutulur; buluta eşitlenmez ve yapay zekâya gönderilmez. Ortak cihazlarda tarayıcı depolamasına erişimi olan kişiler bu kayıtları görebilir.","Only results you explicitly save. Stored in account-scoped browser storage on this device; not synced to the cloud or sent to AI. On shared devices, people with access to browser storage could read these records.")}</p>
  <div className={s.metrics}>
   {[[l("Sınav doğruluk oranı","Quiz accuracy"),percent===null?"—":percent+"%"],[l("Kaydedilen sınav","Saved quizzes"),stats.attempts],[l("Bilinen kart (öz değerlendirme)","Known cards (self-rated)"),stats.knownCards+"/"+stats.reviewedCards],[l("Tamamlanan plan oturumu","Completed plan sessions"),stats.completedSessions+"/"+stats.plannedSessions],[l("İşaretlenen çalışma süresi","Marked study minutes"),stats.minutes+" "+l("dk","min")]].map(([label,value])=><div key={label} className={s.metric}><small>{label}</small><strong>{value}</strong></div>)}
  </div>
  <div className={s.actions}><button type="button" onClick={()=>openTool("study")}>{l("Bilgi kartı / sınav","Flashcards / quiz")}</button><button type="button" onClick={()=>openTool("planner")}>{l("Çalışma planı","Study planner")}</button><button type="button" onClick={()=>openTool("pdf-reader")}>{l("PDF okuyucu","PDF reader")}</button></div>
  <h3>{l("Konu bazlı son sınav sonuçları","Latest quiz by topic")}</h3>
  {!stats.topics.length?<p>{l("Henüz kaydedilmiş sınav yok. Öğrenme Laboratuvarında bir sınav tamamlayıp sonucunu kaydet.","No saved quizzes yet. Complete a quiz in Study Lab and save the result.")}</p>:<><p>{l("Düşük doğruluk oranlı konular üstte. Bu sonuçlar okul notu veya kesin bilgi seviyesi değildir.","Lower accuracy topics appear first. These are not school grades or definitive knowledge levels.")}</p>{stats.topics.map(topic=><div key={topic.topic} className={s.topic}><span>{topic.topic} · {topic.correct}/{topic.total}</span><progress max={100} value={topic.percent}/><small>{topic.percent}%</small></div>)}</>}
  <h3>{l("Kaydedilen çalışmalar","Saved activity")}</h3>
  {!records.length&&<p>{l("Henüz kayıt yok.","No saved activity yet.")}</p>}
  {records.map(r=><article key={r.id} className={s.record}><div><strong>{r.topic}</strong><p>{r.kind==="quiz"?l("Sınav","Quiz"):r.kind==="cards"?l("Bilgi kartları","Flashcards"):l("Çalışma planı","Study plan")} · {r.done}/{r.total}{r.kind==="plan"?" · "+r.minutes+" "+l("dk","min"):""} · {new Date(r.at).toLocaleDateString(en?"en-US":"tr-TR")}</p></div><button type="button" aria-label={l("Kaydı sil: ","Delete record: ")+r.topic} onClick={()=>remove(r.id)}>{l("Sil","Delete")}</button></article>)}
  {!!records.length&&<button type="button" onClick={()=>remove()}>{l("Tüm öğrenme geçmişini sil","Delete all learning history")}</button>}
 </section>
}
