"use client";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {useState,useRef,useEffect} from "react";
import {runWorkflow,WORKFLOW_LIMIT,type WorkflowStage} from "../lib/workspace/agent-engine";
import {buildTaskPlan,workflowFinal,type TaskOutput} from "../lib/workspace/task-plan";
import {parsePresentation} from "../lib/workspace/presentation-plan";
const initial=():WorkflowStage[]=>[{instruction:"Konuyu analiz et ve plan çıkar."},{instruction:"Önceki planı kullanarak ayrıntılı bir taslak oluştur."},{instruction:"Taslağı denetle ve nihai metni düzenle."}];
export function WorkflowBuilder({exportText,initialRequest}:{exportText:(text:string,format?:TaskOutput)=>void;initialRequest?:string}){
 const {t,language}=useInterfaceLanguage();
 const [plan]=useState(()=>initialRequest?buildTaskPlan(initialRequest,language):null);
 const [output,setOutput]=useState<TaskOutput>(plan?.output??"docx");
 const [topic,setTopic]=useState(plan?.topic??""),[steps,setSteps]=useState<WorkflowStage[]>(()=>plan?.steps??initial()),[busy,setBusy]=useState(false),[error,setError]=useState(""),[status,setStatus]=useState("");
 const request=useRef<AbortController|null>(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 const next=steps.findIndex(s=>s.reply===undefined);
 const valid=Boolean(topic.trim())&&steps.every(s=>s.instruction.trim());
 const final=workflowFinal(steps);
 const presentation=output==="pptx"&&final?parsePresentation(final):null;
 function preparePlan(){if(busy||!topic.trim())return;try{const p=buildTaskPlan(topic,language);setSteps(p.steps);setOutput(p.output);setStatus("");setError("");}catch{setError("Konu veya aşama geçersiz.");}}
 function change(i:number,value:string){setSteps(prev=>prev.map((s,j)=>j===i?{instruction:value}:j>i?{instruction:s.instruction}:s));setError("");setStatus("");}
 async function run(mode:"single"|"remaining"){
  if(request.current||busy||next<0||!valid)return;
  const controller=new AbortController();request.current=controller;setBusy(true);setError("");setStatus("Aşamalar işleniyor…");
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
    setSteps(prev=>prev.map((s,i)=>i===index?{...s,...answer}:s));
    setStatus((index+1)+"/"+steps.length+" aşama tamamlandı.");
   }});
   if(controller.signal.aborted)setStatus("Durduruldu. Tamamlanan aşamalar korundu.");
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Aşama başarısız.");else setStatus("Durduruldu. Tamamlanan aşamalar korundu.");}
  finally{if(request.current===controller){request.current=null;setBusy(false);}}
 }
 return <section className="nx-tool-card">
  <h2>{t("Çok aşamalı görev")}</h2><p>{t("En fazla 4 metin aşaması. Aşamaları ayrı ayrı çalıştırabilir veya kalan aşamaların tamamını tek onayla sıraya alabilirsin. Her aşama normal Auto kotasına tabidir; sağlayıcı hatalarında mevcut yeniden deneme kuralları geçerlidir. Harici eylem, web araması ve hafıza kapalıdır.")}</p>
  <label>{t("Konu")}<textarea maxLength={2000} disabled={busy} value={topic} onChange={e=>{setTopic(e.target.value);setSteps(s=>s.map(x=>({instruction:x.instruction})));setStatus("");setError("")}}/></label>
  <div className="nx-tool-row"><button type="button" disabled={busy||!topic.trim()} onClick={preparePlan}>{t("Görev planını hazırla")}</button><label>{t("Çıktı biçimi")}<select value={output} disabled={busy} onChange={e=>setOutput(e.target.value as TaskOutput)}>{["docx","pdf","pptx","txt"].map(f=><option key={f}>{f}</option>)}</select></label></div>
  <p role="status" aria-live="polite">{steps.filter(s=>s.reply!==undefined).length}/{steps.length} aşama tamamlandı. {t(status)}</p>
  {steps.map((s,i)=><article key={i}><h3>{t("Aşama")} {i+1}</h3><textarea aria-label={t("Aşama")+" "+(i+1)+" "+t("talimatı")} maxLength={1000} disabled={busy} value={s.instruction} onChange={e=>change(i,e.target.value)}/>{s.reply!==undefined&&<><small>{s.model}</small><p style={{whiteSpace:"pre-wrap"}}>{s.reply}</p></>}</article>)}
  <div className="nx-tool-row"><button disabled={busy||steps.length>=WORKFLOW_LIMIT} onClick={()=>{setSteps(s=>[...s,{instruction:""}]);setStatus("")}}>{t("Aşama ekle")}</button><button disabled={busy||steps.length<=1} onClick={()=>{setSteps(s=>s.slice(0,-1));setStatus("")}}>{t("Son aşamayı kaldır")}</button><button disabled={busy||next<0||!valid} onClick={()=>void run("single")}>{busy?t("İşleniyor…"):next<0?t("Tamamlandı"):(next+1)+". aşamayı çalıştır"}</button><button disabled={busy||next<0||!valid} onClick={()=>void run("remaining")}>{next<0?t("Tüm aşamalar tamamlandı"):"Kalan "+(steps.length-next)+" aşamayı onayla ve çalıştır"}</button><button disabled={!busy} onClick={()=>request.current?.abort()}>{t("Durdur")}</button><button disabled={busy||!steps.some(s=>s.reply)} onClick={()=>exportText(steps.filter(s=>s.reply).map((s,i)=>"## Aşama "+(i+1)+"\n"+s.reply).join("\n\n"))}>{t("Sonuçları dosyaya aktar")}</button></div>
  {final&&<article><h3>{t("Nihai teslimat")}</h3>{output==="pptx"&&presentation?<p>{presentation.length} {t("slayt")}</p>:null}<pre style={{whiteSpace:"pre-wrap"}}>{final}</pre>{output==="pptx"&&!presentation&&<p role="alert">{t("Slayt biçimi geçersiz. Belge editöründe başlıkları ve maddeleri düzelt.")}</p>}<button type="button" disabled={busy} onClick={()=>exportText(final,output)}>{t("Nihai belgeyi düzenle ve indir")}</button></article>}
  {error&&<p role="alert">{t(error)} {t("Tamamlanan aşamalar korundu.")}</p>}
 </section>
}
