"use client";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {useState,useRef,useEffect} from "react";
import {WORKFLOW_LIMIT,type WorkflowStage} from "../lib/workspace/agent-engine";
import {buildTaskPlan,workflowFinal,type TaskOutput} from "../lib/workspace/task-plan";
import {parsePresentation} from "../lib/workspace/presentation-plan";
import {useWorkJob} from "../lib/workspace/use-work-job";
import {needsRetryConsent} from "../lib/workspace/work-recovery";
import {readTaskCheckpoints,saveTaskCheckpoint,deleteTaskCheckpoint,taskCheckpointKey,TASK_CHECKPOINT_LIMIT,type TaskCheckpoint} from "../lib/workspace/task-checkpoints";
const initial=():WorkflowStage[]=>[{instruction:"Konuyu analiz et ve plan çıkar."},{instruction:"Önceki planı kullanarak ayrıntılı bir taslak oluştur."},{instruction:"Taslağı denetle ve nihai metni düzenle."}];
export function WorkflowBuilder({exportText,initialRequest,account}:{exportText:(text:string,format?:TaskOutput)=>void;initialRequest?:string;account:string}){
 const {t,language}=useInterfaceLanguage();
 const [plan]=useState(()=>initialRequest?buildTaskPlan(initialRequest,language):null);
 const [output,setOutput]=useState<TaskOutput>(plan?.output??"docx");
 const [topic,setTopic]=useState(plan?.topic??""),[steps,setSteps]=useState<WorkflowStage[]>(()=>plan?.steps??initial()),[error,setError]=useState("");
 const l=(tr:string,en:string)=>language==="en"?en:tr;
 const [library,setLibrary]=useState<{tasks:TaskCheckpoint[];error:boolean}>(()=>{try{return {tasks:readTaskCheckpoints(localStorage,account),error:false}}catch{return {tasks:[],error:true}}});
 const [savedId,setSavedId]=useState("");
 const [saveStatus,setSaveStatus]=useState<"saved"|"unsaved"|"error">("unsaved");
 const checkpoint=useRef<{id:string;version:number}|null>(null);
 const work=useWorkJob(account,Boolean(initialRequest),job=>{
  setTopic(job.task.topic);
  setOutput(job.task.output);
  setSteps(job.task.steps);
  setSaveStatus("unsaved");
  setError("");
 });
 const {busy,ready:serverReady,job:remoteJob,connectionError}=work;
 const retry=Boolean(work.attached&&remoteJob&&needsRetryConsent(remoteJob));
 function openRemote(){
  if(!remoteJob||!window.confirm(l("Sunucudaki görevi açmak bu düzenlemeyi değiştirir. Devam edilsin mi?","Replace this draft with the server task?")))return;
  checkpoint.current=null;
  setSavedId("");
  work.open(remoteJob);
 }
 function refreshLibrary(){try{setLibrary({tasks:readTaskCheckpoints(localStorage,account),error:false})}catch{setLibrary({tasks:[],error:true})}}
 useEffect(()=>{const listener=(e:StorageEvent)=>{if(e.key===taskCheckpointKey(account)||e.key===null){try{setLibrary({tasks:readTaskCheckpoints(localStorage,account),error:false})}catch{setLibrary({tasks:[],error:true})}}};window.addEventListener("storage",listener);return()=>window.removeEventListener("storage",listener)},[account]);
 function persist(currentSteps:WorkflowStage[],asCopy=false){
  const previous=asCopy?null:checkpoint.current;
  const id=previous?.id??crypto.randomUUID();
  const tasks=saveTaskCheckpoint(localStorage,account,{id,topic,output,steps:currentSteps,updatedAt:Date.now()},previous?.version);
  const saved=tasks.find(x=>x.id===id)!;checkpoint.current={id,version:saved.updatedAt};setSavedId(id);setLibrary({tasks,error:false});setSaveStatus("saved");
 }
 function save(asCopy=false){if(busy||!topic.trim())return;try{persist(steps,asCopy)}catch{setSaveStatus("error");refreshLibrary()}}
 function load(task:TaskCheckpoint){if(busy||!window.confirm(l("Mevcut düzenleme kaydedilmediyse kaybolabilir. Kayıtlı görev açılsın mı?","Unsaved edits may be lost. Open the saved task?")))return;work.detach();checkpoint.current={id:task.id,version:task.updatedAt};setSavedId(task.id);setTopic(task.topic);setOutput(task.output);setSteps(task.steps.map(s=>({...s})));setSaveStatus("saved");setError("")}
 function remove(task:TaskCheckpoint){if(busy||!window.confirm(l("Bu cihazdaki kayıtlı görev silinsin mi?","Delete this saved task from this device?")))return;try{const tasks=deleteTaskCheckpoint(localStorage,account,task.id,task.updatedAt);setLibrary({tasks,error:false});if(checkpoint.current?.id===task.id){checkpoint.current=null;setSavedId("");setSaveStatus("unsaved")}}catch{setSaveStatus("error");refreshLibrary()}}
 function newTask(){if(busy||!window.confirm(l("Yeni görev açılsın mı? Kaydedilmemiş değişiklikler kaybolabilir.","Start a new task? Unsaved edits may be lost.")))return;work.detach();checkpoint.current=null;setSavedId("");setTopic("");setOutput("docx");setSteps(initial());setSaveStatus("unsaved");setError("");}
 function edited(){work.detach();setSaveStatus("unsaved")}
 const next=steps.findIndex(s=>s.reply===undefined);
 const valid=Boolean(topic.trim())&&steps.every(s=>s.instruction.trim());
 const final=workflowFinal(steps);
 const presentation=output==="pptx"&&final?parsePresentation(final):null;
 function preparePlan(){if(busy||!topic.trim())return;try{const p=buildTaskPlan(topic,language);setSteps(p.steps);setOutput(p.output);edited();setError("");}catch{setError("Konu veya aşama geçersiz.");}}
 function change(i:number,value:string){edited();setSteps(prev=>prev.map((s,j)=>j===i?{instruction:value}:j>i?{instruction:s.instruction}:s));setError("");}
 function run(mode:"single"|"remaining"){
  if(busy||!serverReady||next<0||!valid)return;
  if(retry&&!window.confirm(l(
   "Önceki deneme kota kullanmış olabilir. Tamamlanmayan aşamayı yeniden çalıştırmak istiyor musun?",
   "The previous attempt may have used quota. Run the unfinished stage again?"
  )))return;
  setError("");
  work.start({topic,output,steps},mode,retry);
 }
 const done=steps.filter(step=>step.reply!==undefined).length;
 const progress=work.attached&&remoteJob ? {
  running:l("Görev sunucuda çalışıyor.","Running on the server."),
  completed:l("Tüm aşamalar tamamlandı.","All stages completed."),
  paused:l("Görev duraklatıldı. Sıradaki aşamadan devam edebilirsin.","Paused. You can continue from the next stage."),
  cancelled:l("Görev durduruldu.","Task stopped."),
  failed:l("Aşama tamamlanamadı.","Stage failed."),
  interrupted:l("Aşamanın sonucu doğrulanamadı.","The stage result could not be verified.")
 }[remoteJob.status] : "";
 return <section className="nx-tool-card">
  <h2>{t("Çok aşamalı görev")}</h2><p>{t("En fazla 4 metin aşaması. Aşamaları ayrı ayrı çalıştırabilir veya kalan aşamaların tamamını tek onayla sıraya alabilirsin. Her aşama normal Auto kotasına tabidir; sağlayıcı hatalarında mevcut yeniden deneme kuralları geçerlidir. Harici eylem, web araması ve hafıza kapalıdır.")}</p>
  <section className="nx-no-print" style={{border:"1px solid #7775",padding:12,borderRadius:10}}><h3>{l("Kayıtlı görevler","Saved tasks")}</h3><p>{l("Görevleri yalnızca bu cihazdaki hesabına ayrılmış tarayıcı depolamasına kaydet. Buluta eşitlenmez. Ortak cihazda depolamaya erişebilen kişiler kayıtları görebilir. Sunucu görevi ayrıca hesabında saklanır; bu yerel kütüphaneye kopyalamak için görevi kaydet.","Save tasks in account-scoped browser storage on this device only. No cloud sync. People with access to browser storage on shared devices may read them. The server job is stored separately on your account; save the task to copy it into this local library.")}</p><p role="status">{library.tasks.length}/{TASK_CHECKPOINT_LIMIT} · {saveStatus==="saved"?l("Kaydedildi","Saved"):saveStatus==="error"?l("Kaydedilemedi; depolama dolu, erişilemiyor veya kayıt değişti. Kopya olarak kaydetmeyi dene.","Could not save; storage is full, unavailable or changed. Try saving a copy."):l("Kaydedilmemiş değişiklikler","Unsaved changes")}</p>{library.error&&<p role="alert">{l("Kayıtlı görevler okunamadı; mevcut kayıtların üzerine yazılmadı.","Saved tasks could not be read; existing records were not overwritten.")}</p>}<div className="nx-tool-row"><button type="button" disabled={busy||!topic.trim()||library.error} onClick={()=>save()}>{l("Görevi kaydet","Save task")}</button>{savedId&&<button type="button" disabled={busy||!topic.trim()||library.error||library.tasks.length>=TASK_CHECKPOINT_LIMIT} onClick={()=>save(true)}>{l("Kopya olarak kaydet","Save as copy")}</button>}<button type="button" disabled={busy} onClick={newTask}>{l("Yeni görev","New task")}</button></div>{library.tasks.map(task=><article key={task.id}><strong>{task.topic.slice(0,100)}{task.id===savedId?" •":""}</strong><p>{task.steps.filter(s=>s.reply!==undefined).length}/{task.steps.length} · {task.output.toUpperCase()} · {new Date(task.updatedAt).toLocaleDateString(language==="en"?"en-US":"tr-TR")}</p><button type="button" disabled={busy} onClick={()=>load(task)}>{l("Görevi aç","Open task")}</button><button type="button" disabled={busy} onClick={()=>remove(task)}>{l("Sil","Delete")}</button></article>)}</section>
  {connectionError&&<p role="status">{l("Bağlantı kesildi. Görev yeniden gönderilmeden durumu kontrol ediliyor.","Connection lost. Checking the task without resubmitting it.")}</p>}
  {remoteJob&&!work.attached&&<article>
   <h3>{l("Sunucudaki son görev","Latest server task")}</h3>
   <p>{remoteJob.task.topic.slice(0,120)} · {remoteJob.task.steps.filter(step=>step.reply!==undefined).length}/{remoteJob.task.steps.length}</p>
   <button type="button" disabled={!serverReady} onClick={openRemote}>{l("Sunucudaki görevi aç","Open server task")}</button>
  </article>}
  {retry&&<p role="status">{l("Tamamlanan aşamalar saklandı. Yeni bir deneme ek kota kullanabilir.","Completed stages were saved. Another attempt may use more quota.")}</p>}
  <label>{t("Konu")}<textarea maxLength={2000} disabled={busy} value={topic} onChange={e=>{edited();setTopic(e.target.value);setSteps(s=>s.map(x=>({instruction:x.instruction})));setError("")}}/></label>
  <div className="nx-tool-row"><button type="button" disabled={busy||!topic.trim()} onClick={preparePlan}>{t("Görev planını hazırla")}</button><label>{t("Çıktı biçimi")}<select value={output} disabled={busy} onChange={e=>{edited();setOutput(e.target.value as TaskOutput)}}>{["docx","pdf","pptx","txt"].map(f=><option key={f}>{f}</option>)}</select></label></div>
  <p role="status" aria-live="polite">{done}/{steps.length} {l("aşama tamamlandı.","stages completed.")} {progress}</p>
  {steps.map((s,i)=><article key={i}><h3>{t("Aşama")} {i+1}</h3><textarea aria-label={t("Aşama")+" "+(i+1)+" "+t("talimatı")} maxLength={1000} disabled={busy} value={s.instruction} onChange={e=>change(i,e.target.value)}/>{s.reply!==undefined&&<><small>{s.model}</small><p style={{whiteSpace:"pre-wrap"}}>{s.reply}</p></>}</article>)}
  <div className="nx-tool-row"><button disabled={busy||steps.length>=WORKFLOW_LIMIT} onClick={()=>{edited();setSteps(s=>[...s,{instruction:""}]);}}>{t("Aşama ekle")}</button><button disabled={busy||steps.length<=1} onClick={()=>{edited();setSteps(s=>s.slice(0,-1));}}>{t("Son aşamayı kaldır")}</button><button disabled={busy||!serverReady||next<0||!valid} onClick={()=>void run("single")}>{busy?t("İşleniyor…"):next<0?t("Tamamlandı"):retry?l("Aşamayı tekrar dene","Retry stage"):l((next+1)+". aşamayı çalıştır","Run stage "+(next+1))}</button><button disabled={busy||!serverReady||next<0||!valid} onClick={()=>void run("remaining")}>{next<0?t("Tüm aşamalar tamamlandı"):l("Kalan "+(steps.length-next)+" aşamayı onayla ve çalıştır","Approve and run remaining stages ("+(steps.length-next)+")")}</button><button disabled={remoteJob?.status!=="running"||!serverReady} onClick={work.cancel}>{t("Durdur")}</button><button disabled={busy||!steps.some(s=>s.reply)} onClick={()=>exportText(steps.filter(s=>s.reply).map((s,i)=>"## Aşama "+(i+1)+"\n"+s.reply).join("\n\n"))}>{t("Sonuçları dosyaya aktar")}</button></div>
  {final&&<article><h3>{t("Nihai teslimat")}</h3>{output==="pptx"&&presentation?<p>{presentation.length} {t("slayt")}</p>:null}<pre style={{whiteSpace:"pre-wrap"}}>{final}</pre>{output==="pptx"&&!presentation&&<p role="alert">{t("Slayt biçimi geçersiz. Belge editöründe başlıkları ve maddeleri düzelt.")}</p>}<button type="button" disabled={busy} onClick={()=>exportText(final,output)}>{t("Nihai belgeyi düzenle ve indir")}</button></article>}
  {work.error&&<p role="alert">{t(work.error)}</p>}
  {error&&<p role="alert">{t(error)} {t("Tamamlanan aşamalar korundu.")}</p>}
 </section>
}
