"use client";
import {useInterfaceLanguage} from "./InterfaceLanguage";

import { useEffect, useRef, useState } from "react";
import { runMiniCode } from "../lib/workspace/intelligence";
import { CODE_LAB_MAX_SOURCE, runCodeLabJavaScript } from "../lib/workspace/code-lab";
import type {WorkIntent} from "../lib/workspace/work-intent";
import {runPython,PYTHON_MAX_SOURCE,PYTHON_MAX_INPUT,PYTHON_PACKAGES,type PythonPackage,type PythonLoadingStage} from "../lib/workspace/python-lab";

import {assembleNotebook,dataAnalysisSource,validatePythonDataFile,PYTHON_FILE_LIMIT,type PythonDataFile} from "../lib/workspace/python-data";
import {executionEvidence,codeFeedbackPrompt,parseCodeDraft,type ExecutionEvidence} from "../lib/workspace/code-assistant";

function pngUrl(bytes:Uint8Array){let binary="";for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));return "data:image/png;base64,"+btoa(binary);}

const examples = {
  python: "import statistics\nvalues = [12, 18, 25, 30]\nprint(statistics.mean(values))\n",
  numeric: "a = 15\nb = 25\nprint(a + b)",
  javascript: "const sayılar = [15, 25];\nconsole.log(sayılar.reduce((toplam, sayı) => toplam + sayı, 0));",
};
const runErrors = {
  limit: "JavaScript çalışma sınırı aşıldı.",
  javascript: "JavaScript tamamlanamadı. Sözdizimini ve bellek kullanımını kontrol et.",
  unavailable: "JavaScript ortamı bu tarayıcıda başlatılamadı.",
  stopped: "Çalıştırma durduruldu.",
};

function downloadText(text: string, filename: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CodeLab({ active, exportText,initialRequest }: { active: boolean; exportText: (text: string) => void;initialRequest?:WorkIntent }) {
 const {t,language:interfaceLanguage}=useInterfaceLanguage();
  const [language, setLanguage] = useState<keyof typeof examples>(initialRequest?.language??"python");
  const [drafts, setDrafts] = useState(()=>initialRequest?{python:initialRequest.language==="python"?initialRequest.code??"":"",numeric:initialRequest.language==="numeric"?initialRequest.code??"":"",javascript:initialRequest.language==="javascript"?initialRequest.code??"":""}:examples);
  const [result, setResult] = useState<{ text: string; error: boolean; truncated?: boolean; plots?:string[]; evidence?:ExecutionEvidence } | null>(null);
  const [running, setRunning] = useState(false);
  const [pythonLoading,setPythonLoading]=useState(false);
  const [pythonStage,setPythonStage]=useState<PythonLoadingStage>("frame");
  const loadingLabel={frame:"Python güvenli ortamı hazırlanıyor…",worker:"Python işlemcisi başlatılıyor…",interpreter:"Python yorumlayıcısı yükleniyor…",packages:"Python paketleri yükleniyor…"}[pythonStage];
  const [stdin,setStdin]=useState("");
  const [packages,setPackages]=useState<PythonPackage[]>([]);
  const [dataFile,setDataFile]=useState<PythonDataFile|undefined>();
  const [dataStatus,setDataStatus]=useState("");
  const [readingData,setReadingData]=useState(false);
  const readEpoch=useRef(0);
  const [cells,setCells]=useState<string[]>([]);
  const [notebook,setNotebook]=useState(false);
  async function loadData(file:File){
   const epoch=++readEpoch.current;setReadingData(true);setDataStatus("");setDataFile(undefined);setResult(null);
   try{if(file.size<1||file.size>PYTHON_FILE_LIMIT||!/\.(csv|xlsx)$/i.test(file.name))throw Error();
    const value:PythonDataFile={name:/\.xlsx$/i.test(file.name)?"data.xlsx":"data.csv",bytes:new Uint8Array(await file.arrayBuffer())};
    if(!validatePythonDataFile(value))throw Error();
    if(epoch===readEpoch.current){setDataFile(value);setDataStatus(value.name+" · "+Math.ceil(value.bytes.length/1024)+" KB");}
   }catch{if(epoch===readEpoch.current)setDataStatus(t("Geçersiz veri dosyası; CSV veya XLSX, en fazla 2 MB."));}
   finally{if(epoch===readEpoch.current)setReadingData(false)}
  }
  function loadAnalysis(){if(!dataFile)return;setPackages(old=>[...new Set<PythonPackage>([...old,"pandas",...(dataFile.name==="data.xlsx"?["python-calamine" as const]:[])])]);updateCode(dataAnalysisSource(dataFile.name));}

  const sourceLimit=language==="python"?PYTHON_MAX_SOURCE:CODE_LAB_MAX_SOURCE;
  const currentRun = useRef<AbortController | null>(null);
  const [prompt, setPrompt] = useState(initialRequest?.code?"":initialRequest?.request??"");
  const currentDraft=useRef<AbortController|null>(null);
  const [drafting, setDrafting] = useState(false);
  const [draftStatus, setDraftStatus] = useState("");
  const [feedback,setFeedback]=useState<{action:"repair"|"explain";text:string;evidence:ExecutionEvidence}|null>(null);
  const [feedbackAction,setFeedbackAction]=useState<"repair"|"explain"|null>(null);
  const [shareEvidence,setShareEvidence]=useState(false);
  const code = drafts[language];
  const output = result && !result.error ? result.text : "";
  function downloadCode(){try{downloadText(language==="python"&&notebook?assembleNotebook([code,...cells]):code,language==="python"?"nexus-kod.py":language==="javascript"?"nexus-kod.js":"nexus-kod.txt")}catch{setResult({text:"Toplam kod sınırı aşıldı.",error:true})}}

  useEffect(() => () => { currentRun.current?.abort();currentDraft.current?.abort();readEpoch.current++;setReadingData(false); }, [active]);

  function updateCode(value: string) {
    setDrafts(previous => ({ ...previous, [language]: value }));
    setResult(null);setFeedback(null);setFeedbackAction(null);setShareEvidence(false);
  }

  async function run() {
    if (!active || currentRun.current || currentDraft.current || readingData || (!code.trim()&&!(language==="python"&&notebook&&cells.some(c=>c.trim())))) return;
    if(code.includes("\0")){setResult({text:t("Geçersiz kod."),error:true});return;}
    setFeedback(null);setFeedbackAction(null);setShareEvidence(false);
    if (language === "numeric") {
      try {
        const text=runMiniCode(code);setResult({text,error:false,evidence:executionEvidence(language,code,text,true)});
      } catch (error) {
        const text=error instanceof Error?error.message:"Geçersiz kod.";setResult({text,error:true,evidence:executionEvidence(language,code,text,false)});
      }
      return;
    }

    const controller = new AbortController();
    currentRun.current = controller;
    setRunning(true);
    setResult(null);
    if(language==="python"){
      setPythonStage("frame");setPythonLoading(true);
      try{
        const source=notebook?assembleNotebook([code,...cells]):code;
        const completed=await runPython(source,stdin,packages,controller.signal,()=>setPythonLoading(false),dataFile,setPythonStage);
        if(currentRun.current!==controller)return;
        setResult("text" in completed?{text:completed.text,error:!completed.ok,truncated:completed.truncated,plots:completed.plots.map(pngUrl),evidence:executionEvidence(language,source,completed.text,completed.ok,completed.truncated)}:{text:completed.reason==="limit"?"Python çalışma sınırı aşıldı.":completed.reason==="stopped"?"Çalıştırma durduruldu.":"Python ortamı başlatılamadı. Bağlantıyı ve tarayıcı desteğini kontrol et.",error:true});
      }catch(e){if(currentRun.current===controller)setResult({text:e instanceof Error&&e.message==="size"?"Toplam kod sınırı aşıldı.":"Python ortamı başlatılamadı.",error:true});}
      finally{if(currentRun.current===controller){currentRun.current=null;setPythonLoading(false);setRunning(false);}}
      return;
    }
    const completed = await runCodeLabJavaScript(code, controller.signal);
    if(currentRun.current!==controller)return;
    currentRun.current = null;
    setRunning(false);
    setResult(completed.ok ? {text:completed.text,error:false,truncated:completed.truncated,evidence:executionEvidence(language,code,completed.text,true,completed.truncated)} : {text:runErrors[completed.reason],error:true,...(completed.reason==="javascript"?{evidence:executionEvidence(language,code,runErrors[completed.reason],false)}:{})});
  }

  async function draftCode() {
    if (!active || currentDraft.current || currentRun.current || prompt.trim().length < 3) return;
    const controller=new AbortController();currentDraft.current=controller;
    setDrafting(true);
    setDraftStatus("Kod taslağı hazırlanıyor…");
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.any([controller.signal,AbortSignal.timeout(40000)]),
        body: JSON.stringify({
          stream: false, model: "auto", comparison:true, preferences: { memoryMode: "off", historyRecall: false,webAccess:false,webSearch:false,skipResponseCache:true },
          messages: [{
            role: "user",
            content: (language === "python"
              ? "Tarayıcıdaki Pyodide ortamı için en fazla 12000 karakterlik Python kodu yaz. Sadece kod döndür. Standart kütüphane ve seçili numpy, pandas, matplotlib, python-calamine paketleri kullanılabilir; ağ, cihaz dosyaları, subprocess, pip ve JavaScript köprüsü kullanma. Çıktı için print() kullan. Seçili paketler: "+(packages.join(", ")||"yok")+". Grafik için açık matplotlib figürü bırak. "+(dataFile?"Kullanıcının seçtiği sanal veri dosyası /data/"+dataFile.name+"; Excel için engine=calamine. Dosya içeriği sana verilmedi. ":"")+"Görev: "
              : language === "javascript"
              ? "Code Lab için en fazla 4.000 karakterlik JavaScript yaz. Yalnızca kod döndür. Çıktı için console.log() kullan. DOM, paket, dosya ve ağ işlemleri kullanma. Görev: "
              : "Code Lab için en fazla 60 satırlık sayısal kod yaz. Yalnızca kod döndür. Sayılar, değişkenler, + - * / %, print() ve girintili for i in range(n): kullanabilirsin. Metin, import, dosya veya ağ işlemleri kullanma. Görev: ") + prompt.trim(),
          }],
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Taslak oluşturulamadı.");
      if(data.completionNotice)throw Error("Model yanıtı tamamlanmadı.");
      if(controller.signal.aborted)return;
      const candidate=parseCodeDraft(data.reply,sourceLimit);
      updateCode(candidate);
      setDraftStatus("Taslak editöre eklendi. İnceledikten sonra Çalıştır’a bas.");
    } catch (error) {
      if(!controller.signal.aborted)setDraftStatus(error instanceof Error && !["TimeoutError", "TypeError"].includes(error.name)
        ? error.message : "Kod taslağı alınamadı. Tekrar deneyebilirsin.");
    } finally {
      if(currentDraft.current===controller){currentDraft.current=null;setDrafting(false);}
    }
  }

  async function requestFeedback(){
    const evidence=result?.evidence,action=feedbackAction;
    if(!active||!evidence||!action||!shareEvidence||currentDraft.current||currentRun.current)return;
    const controller=new AbortController();currentDraft.current=controller;setDrafting(true);setDraftStatus("Sonuç değerlendiriliyor…");setFeedback(null);
    try{
      const content=codeFeedbackPrompt(evidence,action,interfaceLanguage);
      const response=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},signal:AbortSignal.any([controller.signal,AbortSignal.timeout(40000)]),body:JSON.stringify({model:"auto",stream:false,comparison:true,preferences:{memoryMode:"off",historyRecall:false,webAccess:false,webSearch:false,skipResponseCache:true},messages:[{role:"user",content}]})});
      const data=await response.json();
      if(!response.ok||data.completionNotice||typeof data.reply!=="string"||!data.reply.trim())throw Error("Sonuç değerlendirilemedi.");
      const text=action==="repair"?parseCodeDraft(data.reply,sourceLimit):data.reply.trim().slice(0,8000);
      if(!controller.signal.aborted){setFeedback({action,text,evidence});setDraftStatus(action==="repair"?"AI önerisi hazır. Henüz çalıştırılmadı.":"AI açıklaması hazır.");}
    }catch(e){if(!controller.signal.aborted)setDraftStatus(e instanceof Error?e.message:"Sonuç değerlendirilemedi.")}
    finally{if(currentDraft.current===controller){currentDraft.current=null;setDrafting(false);setShareEvidence(false);}}
  }
  function applyRepair(){
    if(feedback?.action!=="repair"||feedback.evidence!==result?.evidence||running||drafting)return;
    if(notebook&&!window.confirm(t("Düzeltilen kod tek bir hücreye aktarılacak. Devam et?")))return;
    const next=feedback.text;setNotebook(false);setCells([]);updateCode(next);setDraftStatus("Düzeltilen kod editörde. Çalıştırarak doğrula.");
  }

  return <section className="nx-tool-card nx-code-lab" hidden={!active}>
    <h2 className="nx-no-print">{t("Kod yaz ve çalıştır")}</h2>
    <p className="nx-no-print">{t("1. İsteğini yaz veya kodunu ekle. 2. Kodu inceleyip çalıştır. 3. Sonucu açıkla veya hatayı düzelt.")}</p>
    {initialRequest?.language==="numeric"&&<p>{t("Sayısal kod ortamı tam Python değildir; yalnızca desteklenen sayısal sözdizimi çalışır.")}</p>}
    <p className="nx-no-print">{language === "python"?t("Python tarayıcıdaki izole ortamda çalışır. İlk çalıştırmada yorumlayıcı ve seçili paketler indirilir. İnternet ve cihaz dosyalarına genel erişim yoktur.") : language === "javascript"
      ? t("JavaScript tarayıcıda ayrı bir ortamda çalışır. Çıktı için console.log() kullan.")
      : t("Tarayıcıda sayısal kod yaz. Değişkenler, print() ve range() döngüleri desteklenir.")}</p>
    <label className="nx-no-print" htmlFor="code-lab-language">{t("Çalıştırma ortamı")}</label>
    <select className="nx-no-print" id="code-lab-language" disabled={drafting || running} value={language} onChange={event => {
      setLanguage(event.target.value === "javascript" ? "javascript" : event.target.value==="python"?"python":"numeric");
      setResult(null);setFeedback(null);setFeedbackAction(null);setShareEvidence(false);
      setDraftStatus("");
    }}>
      <option value="python">Python (Pyodide)</option>
      <option value="numeric">{t("Sayısal kod")}</option>
      <option value="javascript">JavaScript</option>
    </select>
    <div className="nx-no-print">
      <h3>{t("Ne yapmak istiyorsun?")}</h3>
      <form onSubmit={(event) => { event.preventDefault(); void draftCode(); }}>
        <label htmlFor="workspace-code-prompt">{t("Yazılacak kodu tarif et")}</label>
        <input id="workspace-code-prompt" value={prompt} maxLength={6000} disabled={drafting || running}
          onChange={(event) => setPrompt(event.target.value)} />
        <button type="submit" disabled={drafting || running || prompt.trim().length < 3}>{t("Kodu hazırla")}</button>
      </form>
      <p role="status">{t(draftStatus)}</p>{drafting&&<button type="button" onClick={()=>currentDraft.current?.abort()}>{t("Durdur")}</button>}
    </div>
    {language==="python"&&<details className="nx-no-print"><summary>{t("Gelişmiş ayarlar")}</summary><fieldset className="nx-no-print"><legend>{t("Python paketleri")}</legend>{PYTHON_PACKAGES.map(p=><label key={p}><input type="checkbox" checked={packages.includes(p)} disabled={running||drafting} onChange={e=>{setPackages(old=>e.target.checked?[...old,p]:old.filter(x=>x!==p));setResult(null)}}/>{p}</label>)}<label>{t("Standart giriş (input), her satır bir değer")}<textarea maxLength={PYTHON_MAX_INPUT} rows={2} value={stdin} disabled={running||drafting} onChange={e=>{setStdin(e.target.value);setResult(null)}}/></label></fieldset>
    <div className="nx-no-print"><details><summary>{t("Veri dosyası")}</summary><p>{t("CSV veya XLSX dosyanı seç (en fazla 2 MB). Yalnızca hassas olmayan örnek veriler kullan; çalıştıracağın kodu kontrol et. Dosya modele gönderilmez; Python ortamı CDN bağlantısı kullanır.")}</p><input type="file" accept=".csv,.xlsx" disabled={running||drafting||readingData} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void loadData(f)}}/><p role="status">{dataStatus}</p>{dataFile&&<div className="nx-tool-row"><button type="button" disabled={running||drafting} onClick={loadAnalysis}>{t("Veri analizi kodunu hazırla")}</button><button type="button" disabled={running||drafting} onClick={()=>{readEpoch.current++;setDataFile(undefined);setDataStatus("");setResult(null)}}>{t("Dosyayı kaldır")}</button></div>}</details><label><input type="checkbox" checked={notebook} disabled={running||drafting} onChange={e=>{setNotebook(e.target.checked);setResult(null)}}/>{t("Hücreli çalışma")}</label>{notebook&&<p>{t("Hücreler tek bir yeni Python oturumunda sırayla çalışır. Değişkenler bu çalıştırma boyunca paylaşılır; sonraki çalıştırmada sıfırlanır.")}</p>}</div></details>}
    <div className="nx-code-grid nx-no-print">
      <div>
        <label htmlFor="workspace-code">{language === "python"?"Python":language === "javascript" ? t("JavaScript kodu") : t("Sayısal kod")}</label>
        <textarea id="workspace-code" spellCheck={false} autoCapitalize="off" autoComplete="off"
          value={code} onChange={(event) => updateCode(event.target.value)} maxLength={sourceLimit} disabled={drafting || running}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && code.trim()) {
              event.preventDefault();
              void run();
            }
          }} />
        {language==="python"&&notebook&&<><p>{t("Ek kod hücreleri")}</p>{cells.map((cell,i)=><div key={i}><label>{t("Hücre")} {i+2}<textarea value={cell} maxLength={PYTHON_MAX_SOURCE} disabled={running||drafting} spellCheck={false} onChange={e=>{setCells(old=>old.map((v,j)=>j===i?e.target.value:v));setResult(null)}}/></label><button type="button" disabled={running||drafting} onClick={()=>{setCells(old=>old.filter((_,j)=>j!==i));setResult(null)}}>{t("Hücreyi sil")}</button></div>)}<button type="button" disabled={running||drafting||cells.length>=11} onClick={()=>setCells(old=>[...old,""])}>{t("Hücre ekle")}</button></>}
        <div className="nx-tool-row">
          {running ? <button type="button" onClick={() => currentRun.current?.abort()}>{t("Durdur")}</button> :
            <button type="button" disabled={drafting || readingData || (!code.trim()&&!(language==="python"&&notebook&&cells.some(c=>c.trim())))} onClick={() => void run()}>{t("Çalıştır")}</button>}
          <button type="button" disabled={drafting || running} onClick={() => updateCode(examples[language])}>{t("Örnek kod")}</button>
          <button type="button" disabled={!code.trim()} onClick={downloadCode}>{t("Kodu indir")}</button>
        </div>
      </div>
      <div>
        <h3>{t("Gerçek çalışma sonucu")}</h3>
        {result&&<p role="status">{t(result.error?"Çalıştırma başarısız.":"Çalıştırma tamamlandı.")}</p>}
        <pre aria-live="polite">{running ? t(pythonLoading?loadingLabel:"Kod çalışıyor…") : result ? (result.error ? `${t("Hata:")} ${t(result.text)}` : result.text || t("(çıktı yok)")) : t("Kodu çalıştırınca çıktı burada görünür.")}</pre>
        {result?.plots?.map((url,i)=><figure key={i}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={url} alt={t("Python grafik çıktısı")+" "+(i+1)} style={{maxWidth:"100%",height:"auto"}}/><a href={url} download={"nexus-plot-"+(i+1)+".png"}>{t("Grafiği indir")}</a></figure>)}
        {result?.truncated && <p role="status">{t("Çıktı sınırına ulaşıldı.")}</p>}
        {result?.evidence&&<div className="nx-no-print"><div className="nx-tool-row"><button type="button" disabled={drafting||running} onClick={()=>{setFeedbackAction("explain");setShareEvidence(false);setFeedback(null)}}>{t("Sonucu açıkla")}</button>{result.error&&<button type="button" disabled={drafting||running} onClick={()=>{setFeedbackAction("repair");setShareEvidence(false);setFeedback(null)}}>{t("Hatayı düzelt")}</button>}</div>
        {feedbackAction&&!feedback&&<div><p>{t("Kod ve gerçek çıktı AI sağlayıcısına gönderilecek; model kotası kullanılır. Hassas veri varsa gönderme.")}</p><details><summary>{t("Gönderilecek içeriği incele")}</summary><pre>{result.evidence.source}</pre><pre>{result.evidence.text}</pre>{result.evidence.truncated&&<small>{t("Çıktı kısaltıldı.")}</small>}</details><label><input type="checkbox" checked={shareEvidence} disabled={drafting} onChange={e=>setShareEvidence(e.target.checked)}/>{t("Bu kod ve çıktının gönderilmesini onaylıyorum.")}</label><button type="button" disabled={!shareEvidence||drafting||running} onClick={()=>void requestFeedback()}>{t("AI ile değerlendir")}</button></div>}
        {feedback&&<article><h3>{t(feedback.action==="repair"?"Düzeltilmiş kod taslağı":"AI açıklaması")}</h3><pre>{feedback.text}</pre>{feedback.action==="repair"&&<button type="button" disabled={running||drafting} onClick={applyRepair}>{t("Düzeltmeyi editöre uygula")}</button>}<button type="button" disabled={drafting} onClick={()=>{setFeedback(null);setFeedbackAction(null);setShareEvidence(false)}}>{t("Kapat")}</button></article>}</div>}
        <div className="nx-tool-row">
          <button type="button" disabled={!output} onClick={() => downloadText(output, "nexus-kod-ciktisi.txt")}>{t("Çıktıyı indir")}</button>
          <button type="button" disabled={!output} onClick={() => exportText(output)}>{t("Dosyaya aktar")}</button>
          <button type="button" disabled={!output} onClick={() => window.print()}>{t("Çıktıyı yazdır")}</button>
        </div>
      </div>
    </div>
    {active && output && <pre className="nx-print-only">{output}</pre>}
  </section>;
}
