"use client";

import {useMemo, useState} from "react";
import {ChevronDown, ChevronLeft, ChevronRight, Copy, Globe} from "lucide-react";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {sourceKind,verifyClaims} from "../lib/core/research-quality";
import {reviewCitations} from "../lib/core/citation-review";
import type {WebSource} from "../lib/core/web-source";
import type {auditWebCitations, auditCitedQuantities} from "../lib/core/inline-web-citations";

type Props = {
  sources: WebSource[];
  text: string;
  audit: ReturnType<typeof auditWebCitations> | null;
  quantities: ReturnType<typeof auditCitedQuantities> | null;
  onCopy: (text:string)=>void;
};

export function WebSourcePanel({sources,text,audit,quantities,onCopy}:Props) {
  const {t,language}=useInterfaceLanguage();
  const label=(tr:string,en:string)=>language==="en"?en:tr;
  const [open,setOpen]=useState(false);
  const [view,setView]=useState<"all"|"claims"|"gaps">("all");
  const [position,setPosition]=useState(0);
  const review=useMemo(()=>open && audit?.markers ? reviewCitations(text,sources) : null,
    [open,audit?.markers,text,sources]);
  const gaps=review?.claims.filter(claim=>claim.needsReview)??[];
  const claims=view==="gaps" ? gaps : review?.claims??[];
  const index=Math.min(position,claims.length-1);
  const selected=view==="all" ? undefined : claims[index];
  const verdict=useMemo(()=>selected?verifyClaims(text,sources).find(c=>c.statement===selected.statement&&c.ids.join()===selected.ids.join()):undefined,[selected,text,sources]);
  const visible=selected ? [...new Set([...selected.ids,...(verdict?.conflicts??[])])] : sources.map((_,i)=>i+1);
  function select(next:typeof view){
    setView(next);
    setPosition(0);
  }

  return <details className="web-source-panel" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary><Globe size={13} aria-hidden="true"/><span>{t("Web kaynakları")} ({sources.length})</span><ChevronDown size={13} className="web-source-chevron" aria-hidden="true"/></summary>
    {audit&&audit.markers===0&&<small role="status">{t("Kaynaklar getirildi. Yanıttaki iddialar için açık bir web atfı bulunamadı.")}</small>}
    {audit&&audit.unresolved>0&&<small role="status">{t("Bazı atıflar getirilen kaynaklarla eşleşmedi. İlgili iddiaları ayrıca kontrol edin.")}</small>}
    {quantities&&quantities.unmatchedClaims>0&&<small role="status">{t("Bazı yüzde veya para tutarları atıf yapılan alıntılarda aynen bulunamadı. Bu bir yanlış bilgi kararı değildir; birim dönüşümleri veya eksik alıntılar nedeniyle de olabilir.")}</small>}
    {review && review.claims.length>0 && <div className="citation-views" role="group" aria-label={label("Kaynak görünümü","Source view")}>
      <button type="button" aria-pressed={view==="all"} onClick={()=>select("all")}>{label("Tüm kaynaklar","All sources")}</button>
      <button type="button" aria-pressed={view==="claims"} onClick={()=>select("claims")}>{label("Atıflar","Citations")} ({review.claims.length})</button>
      {gaps.length>0&&<button type="button" aria-pressed={view==="gaps"} onClick={()=>select("gaps")}>{label("Kontrol et","Review")} ({gaps.length})</button>}
    </div>}
    {review?.limited&&<small>{label("Uzun yanıtın yalnızca ilk bölümü incelendi.","Only the first part of this long answer was reviewed.")}</small>}
    {selected && <div className="citation-review">
      <div className="citation-pager">
        <strong>{label("Atıflı ifade","Cited text")} {index+1} / {claims.length}</strong>
        <button type="button" disabled={index===0} aria-label={label("Önceki ifade","Previous statement")} onClick={()=>setPosition(index-1)}><ChevronLeft size={16}/></button>
        <button type="button" disabled={index===claims.length-1} aria-label={label("Sonraki ifade","Next statement")} onClick={()=>setPosition(index+1)}><ChevronRight size={16}/></button>
      </div>
      <div aria-live="polite" aria-atomic="true">
        <p dir="auto">{selected.statement||label("Atıftan önce okunabilir metin bulunamadı.","No readable text before this citation.")}</p>
        {verdict&&<p>{({
          SUPPORTED:label("Alıntıda metin eşleşmesi","Text matches excerpt"),
          PARTIALLY_SUPPORTED:label("Kısmi eşleşme","Partial match"),
          CONTRADICTED:label("Olası çelişki","Possible contradiction"),
          INSUFFICIENT_EVIDENCE:label("Yetersiz kanıt","Insufficient evidence")
        })[verdict.status]} {verdict.conflicts.map(n=>"["+n+"]").join(" ")}</p>}
        {selected.unresolved&&<strong>{label("Eşleşmeyen kaynak numarası var.","A source number could not be resolved.")}</strong>}
        {selected.values.map(value=><div key={value.label} className="citation-value" data-gap={!value.foundIn.length}>
          <b>{value.label}</b>
          <span>{value.foundIn.length
            ? label("Alıntıda geçiyor","Found in excerpt")+" "+value.foundIn.map(id=>"["+id+"]").join(" ")
            : label("Alıntıda bulunamadı","Missing from excerpts")}</span>
        </div>)}
      </div>
      <small>{label("Bu karşılaştırma yalnızca alıntıları kapsar. İfadenin doğruluğunu kaynakta kontrol et.","Only excerpts are compared. Check the original source to assess the statement.")}</small>
    </div>}
    {visible.length>0&&<>
      <ol key={view+"-"+index}>
        {visible.map(id=>{
          const src=sources[id-1],host=new URL(src.url).hostname;
          return <li key={src.url}>
            {verdict?.conflicts.includes(id)&&<strong>{label("Çelişen alıntı","Conflicting excerpt")}</strong>}
            <a href={src.url} target="_blank" rel="noopener noreferrer">[{id}] {src.title}</a>
            <small>{[host,sourceKind(src),src.publisherHost!==host&&src.publisherHost,src.publishedAt,src.coverage].filter(Boolean).join(" · ")}</small>
            {src.excerpt?.trim()?<blockquote dir="auto">{src.excerpt}</blockquote>:<small>{t("Bu kaynak için alıntı bulunmuyor.")}</small>}
          </li>;
        })}
      </ol>
      <button type="button" className="web-source-copy" onClick={()=>onCopy(visible.map(id=>{
        const src=sources[id-1];
        return "["+id+"] "+src.title+"\n"+src.url;
      }).join("\n\n"))}><Copy size={13} aria-hidden="true"/>{selected?label("İlgili kaynakları kopyala","Copy cited sources"):t("Kaynakları kopyala")}</button>
    </>}
  </details>;
}
