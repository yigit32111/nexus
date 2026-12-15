"use client";
import {useMemo,useState} from "react";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {SheetDataDashboard} from "./SheetDataDashboard";
import {analyzeSheet,appendSheetAggregate,SHEET_FUNCTIONS,type SheetFunction} from "../lib/workspace/spreadsheet-analysis";
export function SpreadsheetPreview({text,onChange,typed,onTyped,disabled}:{text:string;onChange:(text:string)=>void;typed:boolean;onTyped:(enabled:boolean)=>void;disabled:boolean}){
 const {t,language}=useInterfaceLanguage();
 const data=useMemo(()=>analyzeSheet(text),[text]);
 const [operation,setOperation]=useState<SheetFunction>("SUM");
 const next=useMemo(()=>typed?appendSheetAggregate(text,operation):null,[text,operation,typed]);
 const fmt=(value:number|null)=>value===null?"—":new Intl.NumberFormat(language==="tr"?"tr-TR":"en-US",{maximumFractionDigits:6}).format(value);
 return <section className="nx-no-print">
  <h3>{t("Tablo önizlemesi")}</h3>
  <label><input type="checkbox" checked={typed} disabled={disabled} onChange={e=>onTyped(e.target.checked)}/>{t("Sayısal hücreleri ve güvenli formülleri etkinleştir")}</label>
  <p>{t("İlk satır başlıktır. Sütunları sekmeyle ayır; ondalıklar için nokta kullan. Varsayılan Excel çıktısı yalnızca metindir. Etkinleştirildiğinde yalnızca aynı sütundaki önceki satırlara ait SUM, AVERAGE, MIN, MAX ve COUNT formülleri çalışır. Diğer ifadeler metin olarak kalır.")}</p>
  {text.trim()&&!data&&<p role="alert">{t("Geçersiz tablo içeriği.")}</p>}
  {data&&<>
   <p>{data.rows.length} {t("satır")} · {data.width} {t("sütun")}{data.rows.length>20?" · "+t("İlk 20 satır gösteriliyor."):""}</p>
   <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}><thead><tr>{data.summaries.map(s=><th key={s.column} style={{padding:8,border:"1px solid #7775",textAlign:"left"}}>{s.column}</th>)}</tr></thead><tbody>{data.rows.slice(0,20).map((row,i)=><tr key={i}>{data.summaries.map((s,j)=>{const cell=row[j];return <td key={s.column} title={cell?.kind==="formula"?"="+cell.formula:undefined} style={{border:"1px solid #7775",padding:8,fontWeight:i===0?700:400}}>{!cell?"":typed&&cell.kind!=="text"?fmt(cell.value):data.raw[i]?.[j]??""}</td>})}</tr>)}</tbody></table></div>
   <h3>{t("Sayısal veri özeti")}</h3><p>{t("Yalnızca doğrudan sayısal veriler özetlenir; başlıklar, metin ve formül sonuçları hariçtir.")}</p>
   <div style={{overflowX:"auto"}}><table style={{width:"100%",fontSize:13}}><thead><tr>{["Sütun","Adet","Toplam","Ortalama","Minimum","Maksimum"].map(x=><th key={x}>{t(x)}</th>)}</tr></thead><tbody>{data.summaries.filter(s=>s.count).map(s=><tr key={s.column}><td>{s.label}</td><td>{s.count}</td><td>{fmt(s.sum)}</td><td>{fmt(s.average)}</td><td>{fmt(s.min)}</td><td>{fmt(s.max)}</td></tr>)}</tbody></table></div>
   <SheetDataDashboard sheet={data}/>
   {typed&&<><p>{data.formulaCount} {t("geçerli formül")} · {data.blockedFormulas} {t("metin olarak korunan ifade")}</p><div className="nx-tool-row"><select aria-label={t("Formül")} disabled={disabled} value={operation} onChange={e=>setOperation(e.target.value as SheetFunction)}>{SHEET_FUNCTIONS.map(f=><option key={f}>{f}</option>)}</select><button type="button" disabled={disabled||!next} onClick={()=>{if(next)onChange(next)}}>{t("Hesaplama satırı ekle")}</button></div><p>{t("Hesaplama satırı yalnızca formül içermeyen sayısal tablolar için eklenebilir.")}</p></>}
  </>}
 </section>;
}
