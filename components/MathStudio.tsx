"use client";
import {useMemo,useState} from "react";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {compileExpression,sampleGraph,solveEquation,rightTriangle} from "../lib/workspace/math-studio";
import s from "./MathStudio.module.css";

const fmt=(n:number)=>Number.isFinite(n)?Number(n.toPrecision(10)).toString():"—";
const w=640,h=340,pad=36;
type Mode="graph"|"equation"|"calculator"|"geometry";
export function MathStudio({exportText,initialExpression="x^2-4"}:{exportText?:(text:string)=>void;initialExpression?:string}){
 const {language}=useInterfaceLanguage(),en=language==="en",l=(tr:string,eng:string)=>en?eng:tr;
 const [mode,setMode]=useState<Mode>("graph"),[expression,setExpression]=useState(initialExpression),[second,setSecond]=useState(""),[range,setRange]=useState(10),[cursor,setCursor]=useState(0);
 const [a,setA]=useState("1"),[b,setB]=useState("0"),[c,setC]=useState("-4"),[calc,setCalc]=useState("sqrt(81)+2^3"),[calcX,setCalcX]=useState("0"),[legA,setLegA]=useState("3"),[legB,setLegB]=useState("4");
 const [report,setReport]=useState("");
 const graph=useMemo(()=>{
  try{const f=compileExpression(expression),g=second.trim()?compileExpression(second):null;
   return {f,g,lines:sampleGraph(f,-range,range,-range,range),other:g?sampleGraph(g,-range,range,-range,range):[]};
  }catch{return null}
 },[expression,second,range]);
 const sx=(x:number)=>pad+(x+range)/(2*range)*(w-2*pad),sy=(y:number)=>h-pad-(y+range)/(2*range)*(h-2*pad);
 const path=(points:{x:number;y:number}[])=>points.map((p,i)=>(i?"L":"M")+sx(p.x).toFixed(2)+","+sy(p.y).toFixed(2)).join(" ");
 function calculate(){
  setReport("");
  try{
   if(mode==="calculator"){if(!calcX.trim())throw Error();const x=Number(calcX),value=compileExpression(calc)(x);if(!Number.isFinite(value))throw Error();setReport(calc+"\nx = "+fmt(x)+"\n"+l("Sonuç","Result")+" = "+fmt(value));}
   if(mode==="equation"){
    if([a,b,c].some(v=>!v.trim()))throw Error();
    const A=Number(a),B=Number(b),C=Number(c),r=solveEquation(A,B,C);
    const lines=[fmt(A)+"x² + ("+fmt(B)+")x + ("+fmt(C)+") = 0"];
    if(r.kind==="all")lines.push(l("0 = 0: tüm gerçek sayılar çözümdür.","0 = 0: all real numbers are solutions."));
    else if(r.kind==="none")lines.push(l("Sabit sıfır değil: çözüm yok.","Nonzero constant: no solution."));
    else if(r.kind==="linear")lines.push("bx = −c","x = −c/b = "+fmt(r.roots[0]));
    else {
     lines.push("Δ = b² − 4ac = "+fmt(r.discriminant!));
     if(r.kind==="complex")lines.push(l("Gerçek kök yok; karmaşık kökler:","No real roots; complex roots:"),"x = "+fmt(r.real!)+" ± "+fmt(r.imaginary!)+"i");
     else {lines.push("x = (−b ± √Δ)/(2a)");r.roots.forEach((root,i)=>lines.push("x"+(i+1)+" = "+fmt(root)));}
    }
    setReport(lines.join("\n"));
   }
   if(mode==="geometry"){
    const A=Number(legA),B=Number(legB),r=rightTriangle(A,B);
    setReport("c = √(a²+b²) = "+fmt(r.hypotenuse)+"\n"+l("Alan","Area")+" = a·b/2 = "+fmt(r.area)+"\n"+l("Çevre","Perimeter")+" = a+b+c = "+fmt(r.perimeter));
   }
  }catch{setReport(l("Geçersiz değer veya tanımsız sonuç. Girdilerini kontrol et.","Invalid value or undefined result. Check your inputs."))}
 }
 const field=(label:string,value:string,change:(v:string)=>void)=><label>{label}<input value={value} maxLength={256} onChange={e=>{change(e.target.value);setReport("")}}/></label>;
 const ticks=Array.from({length:11},(_,i)=>-range+i*range/5);
 const y=graph?.f(cursor),z=graph?.g?.(cursor);
 return <section className={(exportText?"nx-tool-card ":s.inline+" ")+s.studio}>
  {exportText&&<>
  <h2>Math Studio</h2><p>{l("Fonksiyonları keşfet, denklemleri çöz ve hesaplamaları kontrol et. Tüm hesaplamalar cihazda yapılır; model isteği gönderilmez.","Explore functions, solve equations and check calculations. All computations run on your device without model requests.")}</p>
  <div className={s.tabs} role="group" aria-label={l("Matematik araçları","Math tools")}>{([["graph",l("Grafik","Graph")],["equation",l("Denklem","Equation")],["calculator",l("Hesap makinesi","Calculator")],["geometry",l("Geometri","Geometry")]] as const).map(([id,label])=><button key={id} type="button" aria-pressed={mode===id} onClick={()=>{setMode(id);setReport("")}}>{label}</button>)}</div>
  </>}
  {mode==="graph"?<>
   {exportText&&<>
   {field("f(x)",expression,setExpression)}{field(l("g(x) — isteğe bağlı","g(x) — optional"),second,setSecond)}
   <div className={s.tabs}>{["x^2-4","sin(x)","1/x","sqrt(x)","2*x+1"].map(v=><button key={v} type="button" onClick={()=>setExpression(v)}>{v}</button>)}</div>
   </>}
   <label>{l("Eksen aralığı","Axis range")} ±{range}<input type="range" min={2} max={30} step={1} value={range} onChange={e=>{setRange(Number(e.target.value));setCursor(0)}}/></label>
   {graph?<><svg className={s.graph} viewBox={"0 0 "+w+" "+h} role="img" aria-label={l("Fonksiyon grafiği","Function graph")}>
    <title>{l("Fonksiyon grafiği","Function graph")}</title>
    {ticks.map((t,i)=><g key={i}><line x1={sx(t)} x2={sx(t)} y1={pad} y2={h-pad} stroke="currentColor" opacity={.12}/><line x1={pad} x2={w-pad} y1={sy(t)} y2={sy(t)} stroke="currentColor" opacity={.12}/>{i%2===0&&<><text x={sx(t)} y={h-pad+18} textAnchor="middle">{fmt(t)}</text><text x={pad-6} y={sy(t)+3} textAnchor="end">{fmt(t)}</text></>}</g>)}
    <line x1={pad} x2={w-pad} y1={sy(0)} y2={sy(0)} stroke="currentColor"/><line x1={sx(0)} x2={sx(0)} y1={pad} y2={h-pad} stroke="currentColor"/>
    {graph.lines.map((line,i)=><path key={"f"+i} d={path(line)} stroke="#eab308" strokeWidth={2.5} fill="none"/>)}{graph.other.map((line,i)=><path key={"g"+i} d={path(line)} stroke="#60a5fa" strokeWidth={2.5} fill="none"/>)}
    <line x1={sx(cursor)} x2={sx(cursor)} y1={pad} y2={h-pad} stroke="currentColor" strokeDasharray="4 4"/>
    {typeof y==="number"&&Number.isFinite(y)&&Math.abs(y)<=range&&<circle cx={sx(cursor)} cy={sy(y)} r={4} fill="#eab308"/>}{typeof z==="number"&&Number.isFinite(z)&&Math.abs(z)<=range&&<circle cx={sx(cursor)} cy={sy(z)} r={4} fill="#60a5fa"/>}
   </svg><label>x = {fmt(cursor)}<input type="range" min={-range} max={range} step={0.1} value={cursor} onChange={e=>setCursor(Number(e.target.value))}/></label><p>f(x) = {fmt(y??NaN)}{graph.g&&" · g(x) = "+fmt(z??NaN)}</p><small>{l("Grafik örnekleme yoluyla çizilir; kesiklikler ve küçük ayrıntılar her zaman tam gösterilemeyebilir.","Graph uses numerical sampling; discontinuities and small details may not always be represented exactly.")}</small>{exportText&&<button type="button" onClick={()=>exportText("x\tf(x)"+(graph.g?"\tg(x)":"")+"\n"+Array.from({length:21},(_,i)=>{const x=-range+2*range*i/20;return [fmt(x),fmt(graph.f(x)),...(graph.g?[fmt(graph.g(x))]:[])].join("\t")}).join("\n"))}>{l("Değer tablosunu aktar","Export value table")}</button>}</>:<p role="alert">{l("Fonksiyon ifadesi geçersiz.","Invalid function expression.")}</p>}
  </>:mode==="equation"?<><h3>ax² + bx + c = 0</h3><div className={s.fields}>{field("a",a,setA)}{field("b",b,setB)}{field("c",c,setC)}</div><small>{l("Birinci derece için a = 0 gir. Katsayılar en fazla 10⁹; sıfır olmayan değerlerin mutlak değeri en az 10⁻⁹.","For a linear equation set a = 0. Coefficients: up to 10⁹; nonzero magnitudes at least 10⁻⁹.")}</small></>:mode==="calculator"?<>{field(l("İfade","Expression"),calc,setCalc)}{field("x",calcX,setCalcX)}<p>{l("İşlemler: + − * / ^, sin, cos, tan (radyan), sqrt, abs, ln, log, exp, pi ve e. Çarpma işareti zorunludur.","Operations: + − * / ^, sin, cos, tan (radians), sqrt, abs, ln, log, exp, pi and e. Explicit multiplication required.")}</p></>:<><h3>{l("Dik üçgen","Right triangle")}</h3><div className={s.fields}>{field("a",legA,setLegA)}{field("b",legB,setLegB)}</div><svg className={s.triangle} viewBox="0 0 240 160" role="img" aria-label={l("Dik üçgen şeması, ölçekli değil","Right triangle diagram, not to scale")}><path d="M30 20 V130 H210 Z" stroke="currentColor" fill="none" strokeWidth={2}/><path d="M30 115 H45 V130" stroke="currentColor" fill="none"/><text x="12" y="80">a</text><text x="115" y="150">b</text><text x="125" y="65">c</text></svg></>}
  {mode!=="graph"&&<button type="button" onClick={calculate}>{l("Hesapla ve çöz","Calculate and solve")}</button>}
  {mode!=="graph"&&exportText&&report&&<article><pre className={s.report} aria-live="polite">{report}</pre><button type="button" onClick={()=>exportText(report)}>{l("Çözümü belgeye aktar","Export solution")}</button></article>}
 </section>
}
