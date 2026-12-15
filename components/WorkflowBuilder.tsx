"use client";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {useState,useRef,useEffect} from "react";
import {runWorkflow,WORKFLOW_LIMIT,type WorkflowStage} from "../lib/workspace/agent-engine";
import {buildTaskPlan,workflowFinal,type TaskOutput} from "../lib/workspace/task-plan";
import {parsePresentation} from "../lib/workspace/presentation-plan";
import {readTaskCheckpoints,saveTaskCheckpoint,deleteTaskCheckpoint,taskCheckpointKey,TASK_CHECKPOINT_LIMIT,type TaskCheckpoint} from "../lib/workspace/task-checkpoints";
const initial=():WorkflowStage[]=>[{instruction:"Konuyu analiz et ve plan çıkar."},{instruction:"Önceki planı kullanarak ayrıntılı bir taslak oluştur."},{instruction:"Taslağı denetle ve nihai metni düzenle."}];
export function WorkflowBuilder({exportText,initialRequest,account}:{exportText:(text:string,format?:TaskOutput)=>void;initialRequest?:string;account:string}){
 const {t,language}=useInterfaceLanguage();
 const [plan]=useState(()=>initialRequest?buildTaskPlan(initialRequest,language):null);
 const [output,setOutput]=useState<TaskOutput>(plan?.output??"docx");
 const [topic,setTopic]=useState(plan?.topic??""),[steps,setSteps]=useState<WorkflowStage[]>(()=>plan?.steps??initial()),[busy,setBusy]=useState(false),[error,setError]=useState(""),[status,setStatus]=useState("");
 const request=useRef<AbortController|null>(null);
 const l=(tr:string,en:string)=>language==="en"?en:tr;
 const [library,setLibrary]=useState<{tasks:TaskCheckpoint[];error:boolean}>(()=>{try{return {tasks:readTaskCheckpoints(localStorage,account),error:false}}catch{return {tasks:[],error:true}}});
 const [savedId,setSavedId]=useState("");
 const [saveStatus,setSaveStatus]=useState<"saved"|"unsaved"|"error">("unsaved");
 const checkpoint=useRef<{id:string;version:number}|null>(null);
 function refreshLibrary(){try{setLibrary({tasks:readTaskCheckpoints(localStorage,account),error:false})}catch{setLibrary({tasks:[],error:true})}}
 useEffect(()=>{const listener=(e:StorageEvent)=>{if(e.key===taskCheckpointKey(account)||e.key===null){try{setLibrary({tasks:readTaskCheckpoints(localStorage,account),error:false})}catch{setLibrary({tasks:[],error:true})}}};window.addEventListener("storage",listener);return()=>window.removeEventListener("storage",listener)},[account]);
 function persist(currentSteps:WorkflowStage[],asCopy=false){
  const previous=asCopy?null:checkpoint.current;
  const id=previous?.id??crypto.randomUUID();
  const tasks=saveTaskCheckpoint(localStorage,account,{id,topic,output,steps:currentSteps,updatedAt:Date.now()},previous?.version);
  const saved=tasks.find(x=>x.id===id)!;checkpoint.current={id,version:saved.updatedAt};setSavedId(id);setLibrary({tasks,error:false});setSaveStatus("saved");
 }
 function save(asCopy=false){if(request.current||busy||!topic.trim())return;try{persist(steps,asCopy)}catch{setSaveStatus("error");refreshLibrary()}}
 function load(task:TaskCheckpoint){if(request.current||busy||!window.confirm(l("Mevcut düzenleme kaydedilmediyse kaybolabilir. Kayıtlı görev açılsın mı?","Unsaved edits may be lost. Open the saved task?")))return;checkpoint.current={id:task.id,version:task.updatedAt};setSavedId(task.id);setTopic(task.topic);setOutput(task.output);setSteps(task.steps.map(s=>({...s})));setSaveStatus("saved");setStatus("");setError("")}
 function remove(task:TaskCheckpoint){if(request.current||busy||!window.confirm(l("Bu cihazdaki kayıtlı görev silinsin mi?","Delete this saved task from this device?")))return;try{const tasks=deleteTaskCheckpoint(localStorage,account,task.id,task.updatedAt);setLibrary({tasks,error:false});if(checkpoint.current?.id===task.id){checkpoint.current=null;setSavedId("");setSaveStatus("unsaved")}}catch{setSaveStatus("error");refreshLibrary()}}
 function newTask(){if(request.current||busy||!window.confirm(l("Yeni görev açılsın mı? Kaydedilmemiş değişiklikler kaybolabilir.","Start a new task? Unsaved edits may be lost.")))return;checkpoint.current=null;setSavedId("");setTopic("");setOutput("docx");setSteps(initial());setSaveStatus("unsaved");setError("");setStatus("")}
 function edited(){setSaveStatus("unsaved")}
 useEffect(()=>()=>request.current?.abort(),[]);
 const next=steps.findIndex(s=>s.reply===undefined);
 const valid=Boolean(topic.trim())&&steps.every(s=>s.instruction.trim());
 const final=workflowFinal(steps);
 const presentation=output==="pptx"&&final?parsePresentation(final):null;
 function preparePlan(){if(busy||!topic.trim())return;try{const p=buildTaskPlan(topic,language);setSteps(p.steps);setOutput(p.output);edited();setStatus("");setError("");}catch{setError("Konu veya aşama geçersiz.");}}
 function change(i:number,value:string){edited();setSteps(prev=>prev.map((s,j)=>j===i?{instruction:value}:j>i?{instruction:s.instruction}:s));setError("");setStatus("");}
 async function run(mode:"single"|"remaining"){
  if(request.current||busy||next<0||!valid)return;
  const controller=new AbortController();request.current=controller;setBusy(true);setError("");setStatus("Aşamalar işleniyor…");
  let working=steps.map(s=>({...s}));
  try{
   await runWorkflow({topic,steps,mode,signal:controller.signal,ask:async(content,signal)=>{
    const r=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},signal:AbortSignal.any([signal,AbortSignal.timeout(45000)]),body:JSON.stringify({
     comparison:true,stream:false,model:"auto",preferences:{memoryMode:"off",historyRecall:false,webAccess:false,webSearch:false,skipResponseCache:true,workspaceArea:"work"},
     messages:[{role:"user",content}]
    })});
    const data=await r.json();
    if(!r.ok)throw Error(typeof data.error==="string"?data.error:"Yanıt alınamadı.");
    if(data.completionNotice)throw Error("Model aşamayı tamamlayamadı; aşamayı yeniden deneyebilirsin.");
    return data;
   },onStage:(index,answer)=>{
    if(controller.signal.aborted)return;
    working=working.map((s,i)=>i===index?{...s,...answer}:s);setSteps(working);
    if(checkpoint.current){try{persist(working)}catch{setSaveStatus("error");refreshLibrary();throw Error(l("Kayıt başarısız. Aşama bellekte korundu; devam etmeden önce görevi kaydet veya kopyasını oluştur.","Checkpoint failed. The stage remains in memory; save the task or a copy before continuing."))}}else edited();
    setStatus((index+1)+"/"+steps.length+" aşama tamamlandı.");
   }});
   if(controller.signal.aborted)setStatus("Durduruldu. Tamamlanan aşamalar korundu.");
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Aşama başarısız.");else setStatus("Durduruldu. Tamamlanan aşamalar korundu.");}
  finally{if(request.current===controller){request.current=null;setBusy(false);}}
 }
 return <section className="nx-tool-card">
  <h2>{t("Çok aşamalı görev")}</h2><p>{t("En fazla 4 metin aşaması. Aşamaları ayrı ayrı çalıştırabilir veya kalan aşamaların tamamını tek onayla sıraya alabilirsin. Her aşama normal Auto kotasına tabidir; sağlayıcı hatalarında mevcut yeniden deneme kuralları geçerlidir. Harici eylem, web araması ve hafıza kapalıdır.")}</p>
  <section className="nx-no-print" style={{border:"1px solid #7775",padding:12,borderRadius:10}}><h3>{l("Kayıtlı görevler","Saved tasks")}</h3><p>{l("Görevleri yalnızca bu cihazdaki hesabına ayrılmış tarayıcı depolamasına kaydet. Buluta eşitlenmez. Ortak cihazda depolamaya erişebilen kişiler kayıtları görebilir. Kaydedilen görevlerde tamamlanan her aşama otomatik kaydedilir; düzenlemeleri ayrıca kaydet.","Save tasks in account-scoped browser storage on this device only. No cloud sync. People with access to browser storage on shared devices may read them. Completed stages of saved tasks are checkpointed automatically; save edits separately.")}</p><p role="status">{library.tasks.length}/{TASK_CHECKPOINT_LIMIT} · {saveStatus==="saved"?l("Kaydedildi","Saved"):saveStatus==="error"?l("Kaydedilemedi; depolama dolu, erişilemiyor veya kayıt değişti. Kopya olarak kaydetmeyi dene.","Could not save; storage is full, unavailable or changed. Try saving a copy."):l("Kaydedilmemiş değişiklikler","Unsaved changes")}</p>{library.error&&<p role="alert">{l("Kayıtlı görevler okunamadı; mevcut kayıtların üzerine yazılmadı.","Saved tasks could not be read; existing records were not overwritten.")}</p>}<div className="nx-tool-row"><button type="button" disabled={busy||!topic.trim()||library.error} onClick={()=>save()}>{l("Görevi kaydet","Save task")}</button>{savedId&&<button type="button" disabled={busy||!topic.trim()||library.error||library.tasks.length>=TASK_CHECKPOINT_LIMIT} onClick={()=>save(true)}>{l("Kopya olarak kaydet","Save as copy")}</button>}<button type="button" disabled={busy} onClick={newTask}>{l("Yeni görev","New task")}</button></div>{library.tasks.map(task=><article key={task.id}><strong>{task.topic.slice(0,100)}{task.id===savedId?" •":""}</strong><p>{task.steps.filter(s=>s.reply!==undefined).length}/{task.steps.length} · {task.output.toUpperCase()} · {new Date(task.updatedAt).toLocaleDateString(language==="en"?"en-US":"tr-TR")}</p><button type="button" disabled={busy} onClick={()=>load(task)}>{l("Görevi aç","Open task")}</button><button type="button" disabled={busy} onClick={()=>remove(task)}>{l("Sil","Delete")}</button></article>)}</section>
  <label>{t("Konu")}<textarea maxLength={2000} disabled={busy} value={topic} onChange={e=>{edited();setTopic(e.target.value);setSteps(s=>s.map(x=>({instruction:x.instruction})));setStatus("");setError("")}}/></label>
  <div className="nx-tool-row"><button type="button" disabled={busy||!topic.trim()} onClick={preparePlan}>{t("Görev planını hazırla")}</button><label>{t("Çıktı biçimi")}<select value={output} disabled={busy} onChange={e=>{edited();setOutput(e.target.value as TaskOutput)}}>{["docx","pdf","pptx","txt"].map(f=><option key={f}>{f}</option>)}</select></label></div>
  <p role="status" aria-live="polite">{steps.filter(s=>s.reply!==undefined).length}/{steps.length} aşama tamamlandı. {t(status)}</p>
  {steps.map((s,i)=><article key={i}><h3>{t("Aşama")} {i+1}</h3><textarea aria-label={t("Aşama")+" "+(i+1)+" "+t("talimatı")} maxLength={1000} disabled={busy} value={s.instruction} onChange={e=>change(i,e.target.value)}/>{s.reply!==undefined&&<><small>{s.model}</small><p style={{whiteSpace:"pre-wrap"}}>{s.reply}</p></>}</article>)}
  <div className="nx-tool-row"><button disabled={busy||steps.length>=WORKFLOW_LIMIT} onClick={()=>{edited();setSteps(s=>[...s,{instruction:""}]);setStatus("")}}>{t("Aşama ekle")}</button><button disabled={busy||steps.length<=1} onClick={()=>{edited();setSteps(s=>s.slice(0,-1));setStatus("")}}>{t("Son aşamayı kaldır")}</button><button disabled={busy||next<0||!valid} onClick={()=>void run("single")}>{busy?t("İşleniyor…"):next<0?t("Tamamlandı"):(next+1)+". aşamayı çalıştır"}</button><button disabled={busy||next<0||!valid} onClick={()=>void run("remaining")}>{next<0?t("Tüm aşamalar tamamlandı"):"Kalan "+(steps.length-next)+" aşamayı onayla ve çalıştır"}</button><button disabled={!busy} onClick={()=>request.current?.abort()}>{t("Durdur")}</button><button disabled={busy||!steps.some(s=>s.reply)} onClick={()=>exportText(steps.filter(s=>s.reply).map((s,i)=>"## Aşama "+(i+1)+"\n"+s.reply).join("\n\n"))}>{t("Sonuçları dosyaya aktar")}</button></div>
  {final&&<article><h3>{t("Nihai teslimat")}</h3>{output==="pptx"&&presentation?<p>{presentation.length} {t("slayt")}</p>:null}<pre style={{whiteSpace:"pre-wrap"}}>{final}</pre>{output==="pptx"&&!presentation&&<p role="alert">{t("Slayt biçimi geçersiz. Belge editöründe başlıkları ve maddeleri düzelt.")}</p>}<button type="button" disabled={busy} onClick={()=>exportText(final,output)}>{t("Nihai belgeyi düzenle ve indir")}</button></article>}
  {error&&<p role="alert">{t(error)} {t("Tamamlanan aşamalar korundu.")}</p>}
 </section>
}
