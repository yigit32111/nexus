"use client";
import {useState} from "react";
import {formats,type ArtifactFormat} from "../lib/workspace/cards";
export function ArtifactCard({title,text,initialFormat="pdf"}:{title:string;text:string;initialFormat?:ArtifactFormat}){
 const [format,setFormat]=useState<ArtifactFormat>(initialFormat);const [busy,setBusy]=useState(false);const [error,setError]=useState("");
 const [structuredDocument,setStructuredDocument]=useState(false);
 const supportsDocumentStructure=format==="pdf"||format==="docx";
 async function download(){if(busy)return;setBusy(true);setError("");try{const r=await fetch("/api/artifacts",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title,text,format,structured:supportsDocumentStructure&&structuredDocument})});if(!r.ok){const d=await r.json().catch(()=>({}));throw Error(d.error||"Dosya oluşturulamadı.")}const url=URL.createObjectURL(await r.blob());const a=document.createElement("a");a.href=url;a.download="nexus-output."+format;document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),3000)}catch(e){setError(e instanceof Error?e.message:"Dosya oluşturulamadı.")}finally{setBusy(false)}}
 return <div style={{border:"1px solid var(--line)",borderRadius:9,padding:12,margin:"8px 0"}}><b>{title}</b><p style={{whiteSpace:"pre-wrap",maxHeight:160,overflow:"auto",fontSize:11}}>{text.slice(0,1500)}{text.length>1500?"…":""}</p><div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}><select className="settings-select" style={{width:100}} aria-label="Dosya biçimi" value={format} onChange={e=>setFormat(e.target.value as ArtifactFormat)}>{formats.map(x=><option key={x}>{x}</option>)}</select>
  {supportsDocumentStructure&&<select className="settings-select" aria-label="Belge biçimlendirmesi" value={structuredDocument?"structured":"plain"} onChange={e=>setStructuredDocument(e.target.value==="structured")}>
   <option value="plain">Düz metin</option>
   <option value="structured">Başlıkları (#) ve maddeleri (-) biçimlendir</option>
  </select>}
  <button className="done-button" disabled={busy||!text.trim()||text.length>24000} onClick={download}>{busy?"Oluşturuluyor…":"Dosya indir"}</button></div>{text.length>24000&&<p>Dosya için en fazla 24.000 karakter.</p>}{error&&<p role="alert">{error}</p>}</div>
}
