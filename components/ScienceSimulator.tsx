"use client";
import {useState} from "react";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {waveModel,inheritanceModel,diffusionModel,type Genotype} from "../lib/workspace/science-simulator";
import s from "./ScienceSimulator.module.css";
type Mode="wave"|"inheritance"|"diffusion";
const f=(n:number)=>Number(n.toFixed(3)).toString();
export function ScienceSimulator({exportText}:{exportText:(text:string)=>void}){
 const {language}=useInterfaceLanguage(),en=language==="en",l=(tr:string,eng:string)=>en?eng:tr;
 const [mode,setMode]=useState<Mode>("wave"),[amplitude,setAmplitude]=useState(1),[frequency,setFrequency]=useState(1),[speed,setSpeed]=useState(3),[time,setTime]=useState(0);
 const [first,setFirst]=useState<Genotype>("Aa"),[second,setSecond]=useState<Genotype>("Aa"),[initial,setInitial]=useState(90),[rate,setRate]=useState(.15),[steps,setSteps]=useState(12);
 const wave=waveModel(amplitude,frequency,speed,time),genes=inheritanceModel(first,second),diffusion=diffusionModel(initial,rate,steps);
 const slider=(label:string,value:number,min:number,max:number,step:number,change:(v:number)=>void)=><label>{label}: {f(value)}<input type="range" value={value} min={min} max={max} step={step} onChange={e=>change(Number(e.target.value))}/></label>;
 const genotype=(label:string,value:Genotype,change:(v:Genotype)=>void)=><label>{label}<select value={value} onChange={e=>change(e.target.value as Genotype)}>{(["AA","Aa","aa"] as const).map(g=><option key={g}>{g}</option>)}</select></label>;
 const report=()=>mode==="wave"?["Wave","A = "+amplitude+" m","f = "+frequency+" Hz","v = "+speed+" m/s","t = "+time+" s","λ = "+f(wave.wavelength)+" m","T = "+f(wave.period)+" s"].join("\n"):mode==="inheritance"?["Mendel",first+" × "+second,...Object.entries(genes.counts).map(([g,n])=>g+": "+n*25+"%"),l("Baskın fenotip","Dominant phenotype")+": "+genes.dominant*100+"%"].join("\n"):l("Adım","Step")+"\t"+l("Sol","Left")+"\t"+l("Sağ","Right")+"\n"+diffusion.points.map(p=>[p.step,f(p.left),f(p.right)].join("\t")).join("\n");
 return <section className={"nx-tool-card "+s.lab}>
  <h2>Science Simulator</h2><p>{l("Fizik ve biyoloji kavramlarını dijital modellerle keşfet. Bu modeller öğretim amaçlı basitleştirmelerdir; gerçek deney ölçümleri değildir. Model isteği gönderilmez.","Explore physics and biology with digital models. These are simplified educational models, not real experimental measurements. No AI requests are made.")}</p>
  <div className={s.tabs} role="group" aria-label={l("Simülasyon seç","Select simulation")}>{([["wave",l("Dalga hareketi","Wave motion")],["inheritance",l("Mendel kalıtımı","Mendelian inheritance")],["diffusion",l("Difüzyon","Diffusion")]] as const).map(([id,label])=><button type="button" key={id} aria-pressed={mode===id} onClick={()=>setMode(id)}>{label}</button>)}</div>
  {mode==="wave"?<>
   <h3>{l("Sinüs dalgası","Sine wave")}</h3><p>λ = v / f · T = 1 / f</p>
   {slider(l("Genlik (m)","Amplitude (m)"),amplitude,.1,3,.1,setAmplitude)}
   {slider(l("Frekans (Hz)","Frequency (Hz)"),frequency,.25,3,.25,setFrequency)}
   {slider(l("Yayılma hızı (m/s)","Wave speed (m/s)"),speed,1,6,.5,setSpeed)}
   {slider(l("Zaman (s)","Time (s)"),time,0,10,.05,setTime)}
   <svg viewBox="0 0 600 240" className={s.plot} role="img" aria-label={l("Dalga grafiği","Wave graph")}>
    <line x1="30" x2="570" y1="120" y2="120" stroke="currentColor" opacity=".7"/>
    {Array.from({length:11},(_,i)=><g key={i}><line x1={30+i*54} x2={30+i*54} y1="20" y2="220" stroke="currentColor" opacity=".1"/><text x={30+i*54} y="234" textAnchor="middle">{i}</text></g>)}
    <path d={wave.points.map((p,i)=>(i?"L":"M")+(30+p.x*54).toFixed(2)+","+(120-p.y*30).toFixed(2)).join(" ")} stroke="#eab308" strokeWidth="2.5" fill="none"/>
   </svg><p>{l("Dalga boyu","Wavelength")}: {f(wave.wavelength)} m · {l("Periyot","Period")}: {f(wave.period)} s</p>
   <p>{l("Hız sabitken frekans arttıkça dalga boyu azalır. Genlik değişimi dalga boyunu değiştirmez.","At constant speed, increasing frequency reduces wavelength. Changing amplitude does not change wavelength.")}</p>
  </>:mode==="inheritance"?<>
   <h3>{l("Bezelyede tek karakter kalıtımı","Single-trait inheritance in peas")}</h3><p>{l("A baskın, a çekinik alel. Tam baskınlık ve eşit gamet olasılığı varsayılır. Bu basit model insan özelliklerini tahmin etmek için kullanılmaz.","A is dominant and a is recessive. Assumes complete dominance and equal gamete probabilities. This simple model is not for predicting human traits.")}</p>
   {genotype(l("Birinci ebeveyn","First parent"),first,setFirst)}{genotype(l("İkinci ebeveyn","Second parent"),second,setSecond)}
   <table className={s.punnett}><caption>{l("Punnett karesi","Punnett square")}</caption><thead><tr><th scope="col">×</th>{Array.from(second).map((v,i)=><th scope="col" key={i}>{v}</th>)}</tr></thead><tbody>{Array.from(first).map((v,i)=><tr key={i}><th scope="row">{v}</th>{genes.cells.slice(i*2,i*2+2).map((g,j)=><td key={j} data-recessive={g==="aa"}>{g}</td>)}</tr>)}</tbody></table>
   <p>AA: {genes.counts.AA*25}% · Aa: {genes.counts.Aa*25}% · aa: {genes.counts.aa*25}%</p><p>{l("Baskın fenotip","Dominant phenotype")}: {genes.dominant*100}% · {l("Çekinik fenotip","Recessive phenotype")}: {genes.recessive*100}%</p>
   <small>{l("Yüzdeler olasılıktır; dört yavrunun kesin sonucu değildir.","Percentages are probabilities, not guaranteed outcomes for four offspring.")}</small>
  </>:<>
   <h3>{l("İki bölmeli difüzyon modeli","Two-compartment diffusion model")}</h3>
   <p>{l("Toplam 100 birim madde iki eşit hacimli bölmede dağılır. Her adımda farkın bir kısmı yüksek yoğunluklu bölmeden düşük yoğunluklu bölmeye geçer.","A total of 100 units is distributed between two equal-volume compartments. Each step transfers a fraction of the difference from the higher to lower concentration.")}</p>
   {slider(l("Başlangıç sol miktarı","Initial left amount"),initial,0,100,1,setInitial)}{slider(l("Geçiş katsayısı","Transfer coefficient"),rate,0,.5,.05,setRate)}{slider(l("Adım","Steps"),steps,0,40,1,setSteps)}
   <div className={s.compartments}>{[[l("Sol","Left"),diffusion.left],[l("Sağ","Right"),diffusion.right]].map(([label,value])=><div key={label}><strong>{label}: {f(Number(value))}</strong><div className={s.track}><span style={{width:Number(value)+"%"}}/></div></div>)}</div>
   <svg viewBox="0 0 600 240" className={s.plot} role="img" aria-label={l("Difüzyon miktar grafiği","Diffusion amount graph")}>
    {[0,25,50,75,100].map(v=><g key={v}><line x1="40" x2="570" y1={220-v*2} y2={220-v*2} stroke="currentColor" opacity=".15"/><text x="35" y={224-v*2} textAnchor="end">{v}</text></g>)}
    {(["left","right"] as const).map((key,i)=><polyline key={key} points={diffusion.points.map(p=>(40+530*p.step/Math.max(1,steps))+","+(220-p[key]*2)).join(" ")} stroke={i?"#60a5fa":"#eab308"} strokeWidth="2.5" fill="none"/>)}
   </svg><p>{l("Toplam","Total")}: {f(diffusion.left+diffusion.right)} · {l("Denge hedefi","Equilibrium target")}: 50 / 50</p>
   <small>{l("Bu ayrık adımlı bir modeldir; gerçek difüzyon süresi veya moleküler hareketi hesaplamaz.","This is a discrete-step model; it does not calculate real diffusion time or molecular motion.")}</small>
  </>}
  <button type="button" onClick={()=>exportText(report())}>{l("Deney raporunu belgeye aktar","Export simulation report")}</button>
 </section>
}
