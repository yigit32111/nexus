"use client";
import {useState} from "react";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {buildStudyPlan,planProgress,type StudySession} from "../lib/workspace/study-planner";
import s from "./StudentStudyLab.module.css";
import {LearningSave} from "./LearningSave";

export function StudentStudyPlanner({account,exportText,initial=""}:{initial?:string;account:string;exportText:(text:string)=>void}){
 const {language}=useInterfaceLanguage(),en=language==="en",l=(tr:string,eng:string)=>en?eng:tr;
 const [raw,setRaw]=useState(initial.slice(0,100)),[days,setDays]=useState(5),[minutes,setMinutes]=useState(60),[sessions,setSessions]=useState<StudySession[]>([]),[completed,setCompleted]=useState<Set<number>>(new Set()),[error,setError]=useState("");
 const [sessionId,setSessionId]=useState("");
 const progress=planProgress(sessions,completed);
 const duration=(session:StudySession)=>session.minutes+" "+l("dk çalışma","min study")+(session.breakMinutes?" + "+session.breakMinutes+" "+l("dk mola","min break"):"");
 function create(){try{setSessions(buildStudyPlan(raw.split(/\n/),days,minutes));setSessionId(crypto.randomUUID());setCompleted(new Set());setError("")}catch{setError(l("1–12 ders, 1–7 gün ve günde 15–180 dakika gir.","Enter 1–12 subjects, 1–7 days and 15–180 minutes per day."))}}
 return <section className={"nx-tool-card "+s.lab}>
  <h2>{l("Çalışma planlayıcısı","Study planner")}</h2><p>{l("Dersleri sırayla dağıtan, molalı bir çalışma planı oluştur. Tamamladığın oturumları işaretle. Plan bu sayfada kalır; istersen belge olarak dışa aktar.","Create a study schedule that rotates subjects and includes breaks. Check off completed sessions. The plan stays on this page; export it if you want to keep it.")}</p>
  <label>{l("Dersler (her satıra bir ders)","Subjects (one per line)")}<textarea maxLength={1400} value={raw} onChange={e=>setRaw(e.target.value)} rows={4}/></label>
  <label>{l("Gün sayısı","Days")}<input type="number" min={1} max={7} value={days} onChange={e=>setDays(Number(e.target.value))}/></label>
  <label>{l("Günlük toplam süre (dakika, molalar dahil)","Daily budget (minutes, including breaks)")}<input type="number" min={15} max={180} value={minutes} onChange={e=>setMinutes(Number(e.target.value))}/></label>
  <button type="button" onClick={create} disabled={!raw.trim()}>{l("Plan oluştur","Build plan")}</button>{error&&<p role="alert">{error}</p>}
  {!!sessions.length&&<div className={s.session}>
   <p role="status">{progress.completed}/{progress.total} {l("oturum tamamlandı","sessions complete")} · {progress.minutes}/{progress.plannedMinutes} {l("dk çalışma","min studied")}</p><progress max={progress.total} value={progress.completed}/>
   {[...new Set(sessions.map(x=>x.day))].map(day=><section key={day}><h3>{l("Gün","Day")} {day}</h3>{sessions.filter(x=>x.day===day).map(session=><label key={session.id} className={s.row}><input type="checkbox" checked={completed.has(session.id)} onChange={e=>{const checked=e.target.checked;setCompleted(old=>{const next=new Set(old);if(checked)next.add(session.id);else next.delete(session.id);return next})}}/>{session.subject} · {duration(session)}</label>)}</section>)}
   {sessionId&&progress.completed>0&&<LearningSave key={sessionId} account={account} id={sessionId} kind="plan" done={progress.completed} total={progress.total} minutes={progress.minutes}/>}
   <button type="button" onClick={()=>exportText(sessions.map(x=>(completed.has(x.id)?"[x] ":"[ ] ")+l("Gün ","Day ")+x.day+" · "+x.subject+" · "+duration(x)).join("\n"))}>{l("Planı belgeye aktar","Export plan")}</button>
  </div>}
 </section>
}
