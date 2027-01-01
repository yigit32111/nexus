"use client";
import {useState} from "react";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {waveModel,inheritanceModel,diffusionModel,circuitModel,refractionModel,type Genotype} from "../lib/workspace/science-simulator";
import s from "./ScienceSimulator.module.css";
type Mode="wave"|"inheritance"|"diffusion"|"circuit"|"optics";
const f=(n:number)=>Number(n.toFixed(3)).toString();
export function ScienceSimulator({exportText,initialMode}:{exportText:(text:string)=>void;initialMode?:Mode}){
 const {language}=useInterfaceLanguage(),en=language==="en",l=(tr:string,eng:string)=>en?eng:tr;
 const [mode,setMode]=useState<Mode>(initialMode??"wave"),[amplitude,setAmplitude]=useState(1),[frequency,setFrequency]=useState(1),[speed,setSpeed]=useState(3),[time,setTime]=useState(0);
 const [first,setFirst]=useState<Genotype>("Aa"),[second,setSecond]=useState<Genotype>("Aa"),[initial,setInitial]=useState(90),[rate,setRate]=useState(.15),[steps,setSteps]=useState(12);
 const [voltage,setVoltage]=useState(6),[r1,setR1]=useState(200),[r2,setR2]=useState(400),[n1,setN1]=useState(1),[n2,setN2]=useState(1.5),[angle,setAngle]=useState(40);
 const circuit=circuitModel(voltage,r1,r2),optics=refractionModel(n1,n2,angle);
 const radians=(v:number)=>v*Math.PI/180;
 const wave=waveModel(amplitude,frequency,speed,time),genes=inheritanceModel(first,second),diffusion=diffusionModel(initial,rate,steps);
 const slider=(label:string,value:number,min:number,max:number,step:number,change:(v:number)=>void)=><label>{label}: {f(value)}<input type="range" value={value} min={min} max={max} step={step} onChange={e=>change(Number(e.target.value))}/></label>;
 const genotype=(label:string,value:Genotype,change:(v:Genotype)=>void)=><label>{label}<select value={value} onChange={e=>change(e.target.value as Genotype)}>{(["AA","Aa","aa"] as const).map(g=><option key={g}>{g}</option>)}</select></label>;
 const report=()=>mode==="circuit"?["Virtual series circuit","U = "+voltage+" V","R1 = "+r1+" Ω","R2 = "+r2+" Ω","R = "+circuit.resistance+" Ω","I = "+f(circuit.current*1000)+" mA","U1 = "+f(circuit.drop1)+" V","U2 = "+f(circuit.drop2)+" V"].join("\n"):mode==="optics"?["Refraction","n1 = "+n1,"n2 = "+n2,"θ1 = "+angle+"°",optics.totalInternalReflection?l("Tam yansıma","Total internal reflection"):"θ2 = "+f(optics.transmitted!)+"°"].join("\n"):mode==="wave"?["Wave","A = "+amplitude+" m","f = "+frequency+" Hz","v = "+speed+" m/s","t = "+time+" s","λ = "+f(wave.wavelength)+" m","T = "+f(wave.period)+" s"].join("\n"):mode==="inheritance"?["Mendel",first+" × "+second,...Object.entries(genes.counts).map(([g,n])=>g+": "+n*25+"%"),l("Baskın fenotip","Dominant phenotype")+": "+genes.dominant*100+"%"].join("\n"):l("Adım","Step")+"\t"+l("Sol","Left")+"\t"+l("Sağ","Right")+"\n"+diffusion.points.map(p=>[p.step,f(p.left),f(p.right)].join("\t")).join("\n");
 return <section className={"nx-tool-card "+s.lab}>
  {!initialMode&&<h2>Science Simulator</h2>}<p>{l("Fizik ve biyoloji kavramlarını dijital modellerle keşfet. Bu modeller öğretim amaçlı basitleştirmelerdir; gerçek deney ölçümleri değildir. Model isteği gönderilmez.","Explore physics and biology with digital models. These are simplified educational models, not real experimental measurements. No AI requests are made.")}</p>
  {!initialMode&&<div className={s.tabs} role="group" aria-label={l("Simülasyon seç","Select simulation")}>{([["wave",l("Dalga hareketi","Wave motion")],["inheritance",l("Mendel kalıtımı","Mendelian inheritance")],["diffusion",l("Difüzyon","Diffusion")],["circuit",l("Sanal devre","Virtual circuit")],["optics",l("Işığın kırılması","Refraction")]] as const).map(([id,label])=><button type="button" key={id} aria-pressed={mode===id} onClick={()=>setMode(id)}>{label}</button>)}</div>}
  {mode==="circuit"?<>
   <h3>{l("İdeal seri devre","Ideal series circuit")}</h3>
   <p>{l("Yalnızca dijital Ohm yasası modeli. Gerçek devre kurulumunu veya elektrik güvenliğini temsil etmez.","Digital Ohm's law model only. It does not represent real circuit construction or electrical safety.")}</p>
   {slider(l("Sanal gerilim (V)","Virtual voltage (V)"),voltage,0,9,.5,setVoltage)}
   {slider("R₁ (Ω)",r1,100,1000,100,setR1)}{slider("R₂ (Ω)",r2,100,1000,100,setR2)}
   <svg viewBox="0 0 600 240" className={s.plot} role="img" aria-label={l("İdeal seri devre şeması","Ideal series circuit diagram")}>
    <path d="M80 70 H180 M270 70 H330 M420 70 H520 V170 H80 V138 M80 102 V70" stroke="currentColor" strokeWidth="3" fill="none"/>
    <rect x="180" y="52" width="90" height="36" fill="none" stroke="#eab308" strokeWidth="3"/><rect x="330" y="52" width="90" height="36" fill="none" stroke="#60a5fa" strokeWidth="3"/>
    <path d="M56 102 H104 M66 138 H94" stroke="currentColor" strokeWidth="3"/>
    <text x="225" y="45" textAnchor="middle">R₁ = {r1} Ω</text><text x="375" y="45" textAnchor="middle">R₂ = {r2} Ω</text>
    <text x="125" y="125">U = {voltage} V</text><text x="300" y="195" textAnchor="middle">I = {f(circuit.current*1000)} mA</text>
   </svg>
   <p>R = R₁ + R₂ = {circuit.resistance} Ω</p><p>I = U / R = {f(circuit.current*1000)} mA</p>
   <p>U₁ = {f(circuit.drop1)} V · U₂ = {f(circuit.drop2)} V</p>
   <small>{l("İdeal modelde seri dirençler aynı akımı taşır; gerilim düşümleri toplamı kaynak gerilimidir.","In the ideal model, series resistors carry the same current; their voltage drops sum to the source voltage.")}</small>
  </>:mode==="optics"?<>
   <h3>{l("Snell yasası","Snell's law")}</h3><p>n₁ sin θ₁ = n₂ sin θ₂</p>
   {slider(l("İlk ortamın kırılma indisi","First refractive index"),n1,1,2,.05,setN1)}
   {slider(l("İkinci ortamın kırılma indisi","Second refractive index"),n2,1,2,.05,setN2)}
   {slider(l("Gelme açısı (°)","Incidence angle (°)"),angle,0,89,1,setAngle)}
   <svg viewBox="0 0 600 300" className={s.plot} role="img" aria-label={l("Işığın kırılması şeması","Refraction diagram")}>
    <rect x="0" y="150" width="600" height="150" fill="#60a5fa" opacity=".09"/>
    <line x1="0" y1="150" x2="600" y2="150" stroke="currentColor" opacity=".6"/><line x1="300" y1="12" x2="300" y2="288" stroke="currentColor" strokeDasharray="5 5"/>
    <line x1={300-135*Math.sin(radians(angle))} y1={150-135*Math.cos(radians(angle))} x2="300" y2="150" stroke="#eab308" strokeWidth="3"/>
    {optics.transmitted!==null?<line x1="300" y1="150" x2={300+135*Math.sin(radians(optics.transmitted))} y2={150+135*Math.cos(radians(optics.transmitted))} stroke="#60a5fa" strokeWidth="3"/>:<line x1="300" y1="150" x2={300+135*Math.sin(radians(angle))} y2={150-135*Math.cos(radians(angle))} stroke="#eab308" strokeWidth="3"/>}
    <text x="20" y="26">n₁ = {f(n1)}</text><text x="20" y="280">n₂ = {f(n2)}</text><text x="315" y="22">{l("Normal","Normal")}</text>
   </svg>
   <p>θ₁ = {angle}° · {optics.totalInternalReflection?l("Tam iç yansıma","Total internal reflection"):"θ₂ = "+f(optics.transmitted!)+"°"}</p>
   {optics.critical!==null&&<p>{l("Kritik açı","Critical angle")}: {f(optics.critical)}°</p>}
   <small>{l("Açılar yüzeye dik normal çizgisinden ölçülür. Kısmi yansıma ve ışık şiddeti modellenmez.","Angles are measured from the surface normal. Partial reflection and intensity are not modeled.")}</small>
  </>:mode==="wave"?<>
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
