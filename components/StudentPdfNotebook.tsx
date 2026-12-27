"use client";
import {useEffect,useRef,useState} from "react";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {notebookPrompt,NOTEBOOK_PDF_BYTES,type NotebookDocument,type NotebookTask} from "../lib/workspace/pdf-notebook";
import {parseStudyCards} from "../lib/workspace/study-engine";
import s from "./StudentPdfNotebook.module.css";

const readBase64=(file:File)=>new Promise<string>((resolve,reject)=>{
 const reader=new FileReader();
 reader.onload=()=>typeof reader.result==="string"?resolve(reader.result.split(",")[1]??""):reject(Error("read"));
 reader.onerror=()=>reject(Error("read"));reader.onabort=()=>reject(Error("read"));reader.readAsDataURL(file);
});
export function StudentPdfNotebook({exportText,openStudy,initialPdf,initialQuestion=""}:{initialPdf?:{name:string;dataUrl:string};initialQuestion?:string;exportText:(text:string)=>void;openStudy:(text:string)=>void}){
 const {language}=useInterfaceLanguage(),en=language==="en",l=(tr:string,eng:string)=>en?eng:tr;
 const [doc,setDoc]=useState<NotebookDocument|null>(null),[name,setName]=useState(""),[page,setPage]=useState(1),[search,setSearch]=useState(""),[notes,setNotes]=useState<Record<number,string>>({});
 const [question,setQuestion]=useState(""),[result,setResult]=useState<{page:number;task:NotebookTask;text:string}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>{active.current?.abort();active.current=null},[]);
 const current=doc?.pages[page-1];
 const hits=search.trim()?doc?.pages.filter(p=>p.text.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))??[]:[];
 const report=Object.entries(notes).filter(([,value])=>value.trim()).map(([number,value])=>l("Sayfa ","Page ")+number+"\n"+value).join("\n\n");
 function changePage(n:number){if(!doc||n<1||n>doc.pages.length||busy)return;setPage(n);setResult(null);setQuestion("");setError("")}
 useEffect(()=>{
  if(!initialPdf?.dataUrl.startsWith("data:application/pdf;base64,"))return;
  let live=true;
  queueMicrotask(()=>{
    if(!live)return;
    try{
      const bytes=Uint8Array.from(atob(initialPdf.dataUrl.split(",")[1]),c=>c.charCodeAt(0));
      void load(new File([bytes],initialPdf.name,{type:"application/pdf"}));
    }catch{setError("PDF okunamadı.")}
  });
  return ()=>{live=false};
  // Use only the file captured on opening this panel.
 },[]);
 async function load(file:File){
  if(active.current)return;
  if(!/\.pdf$/i.test(file.name)||file.size<8||file.size>NOTEBOOK_PDF_BYTES){setError(l("En fazla 8 MB boyutunda PDF seç.","Choose a PDF up to 8 MB."));return}
  if(doc&&report&&!window.confirm(l("Yeni PDF açılırsa mevcut notların silinecek. Devam et?","Opening another PDF clears your current notes. Continue?")))return;
  const controller=new AbortController();active.current=controller;setBusy(true);setError("");
  try{
   const base64=await readBase64(file);
   if(controller.signal.aborted)return;
   const response=await fetch("/api/workspace/pdf",{method:"POST",signal:controller.signal,headers:{"Content-Type":"application/json"},body:JSON.stringify({base64})});
   const data=await response.json();
   if(!response.ok)throw Error(data.error||l("PDF açılamadı.","Could not open PDF."));
   if(!Array.isArray(data.pages)||!data.pages.length||!Number.isInteger(data.totalPages))throw Error(l("PDF yanıtı geçersiz.","Invalid PDF response."));
   if(!controller.signal.aborted){setDoc(data);setName(file.name);setPage(1);setSearch("");setNotes({});setResult(null);setQuestion(initialQuestion.slice(0,1000))}
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:l("PDF açılamadı.","Could not open PDF."))}
  finally{if(active.current===controller){active.current=null;setBusy(false)}}
 }
 async function ask(task:NotebookTask){
  if(!current?.text.trim()||active.current)return;
  const controller=new AbortController();active.current=controller;setBusy(true);setError("");setResult(null);
  try{
   const content=notebookPrompt(current,task,language,question);
   const response=await fetch("/api/chat",{method:"POST",signal:controller.signal,headers:{"Content-Type":"application/json"},body:JSON.stringify({model:"auto",stream:false,comparison:true,preferences:{memoryMode:"off",webAccess:false,webSearch:false,skipResponseCache:true},messages:[{role:"user",content}]})});
   const data=await response.json();
   if(!response.ok)throw Error(data.error||l("AI yanıtı alınamadı.","AI response unavailable."));
   if(data.completionNotice||typeof data.reply!=="string"||!data.reply.trim()||data.reply.length>24000)throw Error(l("Yanıt eksik veya çok uzun. Tekrar dene.","Response incomplete or too long. Try again."));
   if(!controller.signal.aborted)setResult({page:current.number,task,text:data.reply.trim()});
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:l("Yanıt alınamadı.","Response unavailable."))}
  finally{if(active.current===controller){active.current=null;setBusy(false)}}
 }
 function transferCards(){
  if(result?.task!=="cards")return;
  try{parseStudyCards(result.text);openStudy(result.text)}catch{setError(l("AI kart biçimi geçersiz. Sonucu düzenleyip Öğrenme Laboratuvarına elle aktar.","AI card format is invalid. Edit the result and paste it into Study Lab."))}
 }
 return <section className={"nx-tool-card "+s.notebook}>
  <h2>{l("PDF Reader & AI Notebook","PDF Reader & AI Notebook")}</h2>
  <p>{l("PDF'yi sayfa sayfa metin olarak oku, ara ve not al. İlk 50 sayfa, en fazla 8 MB. Görüntü tabanlı sayfalar bu araçta OCR ile okunmaz. Notlar oturumluk; ayrılmadan dışa aktar.","Read PDF text page by page, search and take notes. First 50 pages, up to 8 MB. Image-only pages are not OCR processed here. Notes are session-only; export before leaving.")}</p>
  <label>{l("PDF aç","Open PDF")}<input type="file" accept=".pdf,application/pdf" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void load(f)}}/></label>
  {busy&&<div role="status">{l("İşleniyor…","Processing…")} <button type="button" onClick={()=>active.current?.abort()}>{l("İptal","Cancel")}</button></div>}{error&&<p role="alert">{error}</p>}
  {doc&&current&&<>
   <p className={s.filename}>{name} · {doc.pages.length}/{doc.totalPages} {l("sayfa","pages")}</p>
   {doc.totalPages>doc.pages.length&&<p role="status">{l("Belgenin tamamı okunmadı.","The full document was not read.")}</p>}
   <div className={s.row}><button type="button" disabled={busy||page===1} onClick={()=>changePage(page-1)}>{l("Önceki","Previous")}</button><select aria-label={l("Sayfa seç","Select page")} value={page} disabled={busy} onChange={e=>changePage(Number(e.target.value))}>{doc.pages.map(p=><option key={p.number} value={p.number}>{l("Sayfa ","Page ")}{p.number}</option>)}</select><button type="button" disabled={busy||page===doc.pages.length} onClick={()=>changePage(page+1)}>{l("Sonraki","Next")}</button></div>
   <label>{l("Okunan sayfalarda ara","Search extracted pages")}<input value={search} maxLength={120} onChange={e=>setSearch(e.target.value)}/></label>
   {search.trim()&&<div className={s.row} aria-label={l("Arama sonuçları","Search results")}>{hits.length?hits.map(p=><button key={p.number} type="button" disabled={busy} onClick={()=>changePage(p.number)}>{l("Sayfa ","Page ")}{p.number}</button>):<span>{l("Eşleşme yok","No matches")}</span>}</div>}
   <div className={s.columns}>
    <article className={s.reader}><h3>{l("Sayfa ","Page ")}{page}</h3>{current.truncated&&<p role="status">{l("Bu sayfanın metni kesildi.","This page text was truncated.")}</p>}<pre>{current.text||l("Okunabilir metin bulunamadı.","No extractable text found.")}</pre></article>
    <div className={s.notes}><h3>{l("Sayfa notları","Page notes")}</h3><textarea aria-label={l("Sayfa notu","Page note")} rows={8} maxLength={400} value={notes[page]??""} onChange={e=>setNotes(old=>({...old,[page]:e.target.value}))}/><small>{l("Sayfa başına 400 karakter; notlar yalnızca bu oturumda.","400 characters per page; notes are session-only.")}</small><button type="button" disabled={!report.trim()||busy} onClick={()=>exportText(report)}>{l("Tüm notları belgeye aktar","Export all notes")}</button></div>
   </div>
   <h3>{l("AI çalışma araçları","AI study tools")}</h3><p>{l("Yalnızca seçili sayfanın çıkarılan metni ve yazdığın soru model sağlayıcısına gönderilir; mevcut Auto kotası geçerlidir. Sonuçları belgeyle karşılaştır.","Only the selected page's extracted text and your question are sent to the model provider; existing Auto quotas apply. Verify results against the document.")}</p>
   <label>{l("Bu sayfa hakkında soru (isteğe bağlı)","Question about this page (optional)")}<input value={question} maxLength={1000} disabled={busy} onChange={e=>setQuestion(e.target.value)}/></label>
   <div className={s.row}>{([["summary",l("Sayfayı özetle","Summarize page")],["explain",l("Açıkla / yanıtla","Explain / answer")],["cards",l("Bilgi kartı üret","Generate flashcards")]] as const).map(([task,label])=><button key={task} type="button" disabled={busy||!current.text.trim()} onClick={()=>void ask(task)}>{label}</button>)}</div>
   {result&&<article className={s.reader}><h3>{l("AI taslağı · Sayfa ","AI draft · Page ")}{result.page}</h3><pre>{result.text}</pre>{result.task==="cards"&&<button type="button" onClick={transferCards}>{l("Öğrenme Laboratuvarında düzenle","Review in Study Lab")}</button>}<button type="button" onClick={()=>exportText(result.text)}>{l("Taslağı belgeye aktar","Export draft")}</button></article>}
  </>}
 </section>
}
