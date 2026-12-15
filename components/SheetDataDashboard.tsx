"use client";
import {useMemo,useState} from "react";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import type {analyzeSheet} from "../lib/workspace/spreadsheet-analysis";
import {buildSheetSeries,chartPage,chartDomain,chartPosition,type ChartOrder} from "../lib/workspace/sheet-dashboard";
import s from "./SheetDataDashboard.module.css";
type Sheet=NonNullable<ReturnType<typeof analyzeSheet>>;
export function SheetDataDashboard({sheet}:{sheet:Sheet}){
 const {language}=useInterfaceLanguage(),l=(tr:string,en:string)=>language==="en"?en:tr;
 const numeric=sheet.summaries.flatMap((c,i)=>c.count?[i]:[]);
 const [selected,setSelected]=useState<number|null>(null),[label,setLabel]=useState(-1),[query,setQuery]=useState(""),[order,setOrder]=useState<ChartOrder>("row"),[kind,setKind]=useState<"bar"|"line">("bar"),[requested,setRequested]=useState(0),[focus,setFocus]=useState<number|null>(null);
 const valueColumn=selected!==null&&numeric.includes(selected)?selected:numeric[0]??-1;
 const labelColumn=label<sheet.width?label:-1;
 const series=useMemo(()=>buildSheetSeries(sheet,valueColumn,labelColumn,query,kind==="line"?"row":order),[sheet,valueColumn,labelColumn,query,order,kind]);
 const page=chartPage(series?.points??[],requested),domain=chartDomain(series?.min??null,series?.max??null),zero=chartPosition(0,domain);
 const format=(value:number|null)=>value===null?"—":new Intl.NumberFormat(language==="en"?"en-US":"tr-TR",{maximumFractionDigits:6}).format(value);
 const reset=()=>{setRequested(0);setFocus(null)};
 if(!series)return null;
 const active=page.points.find(p=>p.row===focus);
 const firstRow=page.points[0]?.row??0,lastRow=page.points.at(-1)?.row??firstRow;
 const coords=page.points.map(p=>({x:lastRow===firstRow?300:48+(p.row-firstRow)*504/(lastRow-firstRow),y:224-chartPosition(p.value,domain)*200,point:p}));
 const segments=coords.slice(1).flatMap((p,i)=>p.point.row===coords[i].point.row+1?[{from:coords[i],to:p}]:[]);
 return <section className={s.panel} aria-label={l("Veri analizi paneli","Data analysis dashboard")}>
  <header><h3>{l("Veri analizi paneli","Data analysis dashboard")}</h3><p>{l("Grafikler doğrudan tablodan hesaplanır. Eksik, metinsel ve formül hücreleri çizilmez. Veri cihazından ayrılmaz.","Charts are calculated from the table. Missing, text and formula cells are excluded. Data stays on your device.")}</p></header>
  <div className={s.controls}>
   <label>{l("Değer sütunu","Value column")}<select value={valueColumn} onChange={e=>{setSelected(Number(e.target.value));reset()}}>{numeric.map(i=><option key={i} value={i}>{sheet.summaries[i].column} · {sheet.summaries[i].label.slice(0,100)}</option>)}</select></label>
   <label>{l("Etiket sütunu","Label column")}<select value={labelColumn} onChange={e=>{setLabel(Number(e.target.value));reset()}}><option value={-1}>{l("Satır numarası","Row number")}</option>{sheet.summaries.map((c,i)=><option key={i} value={i}>{c.column} · {c.label.slice(0,100)}</option>)}</select></label>
   <label>{l("Grafik türü","Chart type")}<select value={kind} onChange={e=>{setKind(e.target.value==="line"?"line":"bar");reset()}}><option value="bar">{l("Sütun grafik","Bar chart")}</option><option value="line">{l("Çizgi grafik","Line chart")}</option></select></label>
   <label>{l("Etiket filtresi","Filter labels")}<input value={query} maxLength={100} onChange={e=>{setQuery(e.target.value);reset()}} placeholder={l("Etikette ara…","Search labels…")}/></label>
   {kind==="bar"&&<label>{l("Sıralama","Order")}<select value={order} onChange={e=>{setOrder(e.target.value as ChartOrder);reset()}}><option value="row">{l("Tablo sırası","Table order")}</option><option value="ascending">{l("Küçükten büyüğe","Ascending")}</option><option value="descending">{l("Büyükten küçüğe","Descending")}</option></select></label>}
  </div>
  <div className={s.metrics}>{[[l("Geçerli değer","Valid values"),series.count],[l("Toplam","Total"),series.count?series.sum:null],[l("Ortalama","Mean"),series.average],[l("Medyan","Median"),series.median],[l("Minimum","Minimum"),series.min],[l("Maksimum","Maximum"),series.max]].map(([name,value])=><div key={String(name)}><small>{name}</small><strong>{format(value as number|null)}</strong></div>)}</div>
  <p className={s.note}>{l("Hariç tutulan satırlar","Excluded rows")}: {series.missing} {l("eksik/metin","missing/text")} · {series.formulaRows} {l("formül","formula")} · {series.filtered} {l("filtre","filtered")}. {l("Özet tüm filtrelenen sayısal satırları kapsar.","Summary covers all matching numeric rows.")}</p>
  {series.count===0?<p role="status">{l("Filtreyle eşleşen sayısal veri yok.","No matching numeric data.")}</p>:<>
   <div className={s.pager}><button type="button" disabled={page.page===0} onClick={()=>{setRequested(page.page-1);setFocus(null)}}>{l("Önceki","Previous")}</button><span>{page.page+1}/{page.pageCount} · {page.points.length}/{series.count} {l("değer","values")}</span><button type="button" disabled={page.page+1>=page.pageCount} onClick={()=>{setRequested(page.page+1);setFocus(null)}}>{l("Sonraki","Next")}</button></div>
   <p className={s.note}>{l("Ölçek tüm eşleşen değerlerden hesaplanır.","Scale is calculated from all matching values.")} {format(domain.low)} – {format(domain.high)}</p>
   {kind==="bar"?<div className={s.bars}>{page.points.map(p=>{const pos=chartPosition(p.value,domain);return <button type="button" key={p.row} className={s.barRow} aria-pressed={focus===p.row} onClick={()=>setFocus(p.row)} title={p.label+" · "+format(p.value)}><span className={s.label}>{p.label}</span><span className={s.track}><span className={s.baseline} style={{left:(zero*100)+"%"}}/><span className={p.value<0?s.negative:s.positive} style={{left:Math.min(pos,zero)*100+"%",width:Math.abs(pos-zero)*100+"%"}}/></span><strong>{format(p.value)}</strong></button>})}</div>:<>
    <svg className={s.line} viewBox="0 0 600 260" role="img" aria-label={l("Satır sırasına göre çizgi grafik","Line chart in row order")}>
     <line x1="48" x2="552" y1={224-zero*200} y2={224-zero*200} stroke="currentColor" strokeOpacity=".45" strokeDasharray="4 4"/>
     {segments.map(({from,to})=><line key={to.point.row} x1={from.x} x2={to.x} y1={from.y} y2={to.y} stroke="var(--accent,#d5b65a)" strokeWidth="2.5"/>)}
     {coords.map(({x,y,point})=><circle key={point.row} cx={x} cy={y} r={focus===point.row?6:4} fill="var(--accent,#d5b65a)"><title>{point.label} · {format(point.value)}</title></circle>)}
     <text x="48" y="248" fontSize="10" fill="currentColor">{page.points[0]?.row}</text><text x="552" y="248" textAnchor="end" fontSize="10" fill="currentColor">{page.points.at(-1)?.row}</text>
    </svg><p className={s.note}>{l("Eksik veya filtrelenen satırlar arasında çizgi birleştirilmez. Noktaları aşağıdaki tablodan seçebilirsin.","Lines do not bridge missing or filtered rows. Select points using the table below.")}</p>
   </>}
   {active&&<p role="status">{l("Seçilen","Selected")}: {active.label} · {l("Satır","Row")} {active.row} · <strong>{format(active.value)}</strong></p>}
   <details><summary>{l("Grafik verilerini göster","Show chart data")}</summary><div className={s.tableWrap}><table><thead><tr><th>{l("Satır","Row")}</th><th>{l("Etiket","Label")}</th><th>{l("Değer","Value")}</th></tr></thead><tbody>{page.points.map(p=><tr key={p.row}><td>{p.row}</td><td><button type="button" aria-pressed={focus===p.row} onClick={()=>setFocus(p.row)}>{p.label}</button></td><td>{format(p.value)}</td></tr>)}</tbody></table></div></details>
  </>}
 </section>;
}
