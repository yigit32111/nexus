"use client";
import {useRef,useEffect,useState} from "react";
import {useResearchSearch} from "../lib/workspace/use-research-search";
import {workAnswer,runSteps,stagePrompt,type Answer} from "../lib/workspace/work-run";
import type {WorkPlan} from "../lib/workspace/work-plan";
import {parseChart} from "../lib/workspace/intelligence";
import type {ModelInfo} from "../types/nexus";
import {InteractiveChart} from "./InteractiveChart";
import {useInterfaceLanguage} from "./InterfaceLanguage";

const labels={research:["Kaynak araştırması","Research"],first:["Birinci görüş","First opinion"],second:["İkinci görüş","Second opinion"],summary:["Ortak noktalar ve farklar","Comparison"],chart:["Grafik","Chart"],files:["Belge taslağı","Draft"]};
export function WorkRun({taskBusy,chatBusy,plan,account,models,save,edit}:{taskBusy:React.RefObject<boolean>;chatBusy:boolean;plan:WorkPlan;account:string;models:ModelInfo[];save:(text:string)=>void;edit:(text:string)=>void}){
 const en=useInterfaceLanguage().language==="en";
 const steps=runSteps(plan);
 const lookup=useResearchSearch(account);
 const [answers,setAnswers]=useState<Answer[]>([]),[choices,setChoices]=useState(["auto","auto"]);
 const [query,setQuery]=useState(plan.request.slice(0,200));
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[done,setDone]=useState(false);
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>{active.current?.abort();active.current=null;taskBusy.current=false},[taskBusy]);
 const stop=()=>{active.current?.abort();lookup.cancel()};
 async function run(){
  if(active.current||done||chatBusy||taskBusy.current)return;
  taskBusy.current=true;
  const controller=new AbortController(),signal=controller.signal;
  active.current=controller;
  setBusy(true);setError("");setAnswers([]);
  const rows:Answer[]=[];
  let evidence="",first:Answer|undefined;
  try{
   for(const step of steps){
    signal.throwIfAborted();
    if(step==="research"){
     const result=await lookup.run(query,"all",true);
     if(!result.sources.length)throw Error(en?"No sources found":"Kaynak bulunamadı.");
     evidence=result.sources.slice(0,8).map((r,i)=>"["+(i+1)+"] "+r.title+" "+r.url+"\n"+r.text.slice(0,600)).join("\n");
    }
    signal.throwIfAborted();
    const input=step==="summary"?rows.slice(-2).map(r=>r.model+" "+r.reply.slice(0,4600)).join("\n"):evidence;
    const answer=await workAnswer(account,stagePrompt(step,plan,input),signal,
     step==="second"?first?.model:step==="first"&&choices[1]!=="auto"?choices[1]:undefined,
     step==="first"?choices[0]:step==="second"?choices[1]:"auto");
    if(step==="first")first=answer;
    if(step==="chart"){
     answer.reply=answer.reply.replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi,"");
     if(!parseChart(answer.reply))throw Error(en?"No valid chart data. Provide numbers.":"Grafik için geçerli sayısal veri bulunamadı. Sayıları ekle.");
    }
    if(step==="research")answer.reply+="\n\n"+evidence.split("\n").filter(line=>/^\[\d+\]/.test(line)).join("\n");
    if(step!=="first"&&step!=="second")evidence+="\n"+answer.reply.slice(0,5200);
    rows.push(answer);setAnswers([...rows]);
   }
   signal.throwIfAborted();
   save(rows.map((r,i)=>"### "+labels[steps[i]][+en]+" · "+r.model+"\n"+r.reply).join("\n\n"));
   setDone(true);
  }catch(e){if(!signal.aborted)setError(e instanceof Error?e.message:"Error");}
  finally{if(!signal.aborted||active.current===controller)taskBusy.current=false;active.current=null;setBusy(false)}
 }
 return <section className="nx-tool-card nx-run">
 <h2>{steps.includes("first")?"Multi-AI":en?"Work plan":"Çalışma planı"}</h2>
 <p>{plan.request}</p>{plan.context&&<details><summary>{en?"Conversation context":"Sohbet bağlamı"}</summary><pre>{plan.context}</pre></details>}
 {steps.includes("research")&&<label>{en?"Public search query · Wikipedia and Crossref":"Dış kaynaklara gönderilecek sorgu · Vikipedi ve Crossref"}<input disabled={busy||done} value={query} onChange={e=>setQuery(e.target.value)} maxLength={200}/></label>}
 {steps.includes("first")&&choices.map((v,i)=><label key={i}>{en?"Model ":"Model "}{i+1}<select disabled={busy||done} value={v} onChange={e=>setChoices(choices.map((m,j)=>j===i?e.target.value:m))}><option value="auto">Auto</option>{models.filter(m=>m.free&&m.available!==false&&m.id!==choices[1-i]).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>)}
 <ol aria-live="polite">{steps.map((s,i)=><li key={s}>{answers[i]?"✓ ":busy&&i===answers.length?"◉ ":"○ "}{labels[s][+en]} {s==="research"&&lookup.progress}</li>)}</ol>
 {!done&&!busy&&<><p>{steps.length} {en?"free model calls · uses quota · 0 premium credits":"ücretsiz model çağrısı · kota kullanır · 0 premium kredi"}</p><button type="button" disabled={chatBusy} onClick={run}>{answers.length?(en?"Restart":"Baştan başlat"):(en?"Start work":"Çalışmayı başlat")}</button></>}
 {busy&&<button type="button" onClick={stop}>{en?"Stop":"Durdur"}</button>}
 {error&&<p role="alert">{error}</p>}
 {answers.map((a,i)=><article key={i}><h3>{labels[steps[i]][+en]} · {a.model}</h3>{steps[i]==="chart"?<InteractiveChart raw={a.reply}/>:<p style={{whiteSpace:"pre-wrap"}}>{a.reply}</p>}</article>)}
 {done&&<button type="button" onClick={()=>edit(answers.at(-1)!.reply)}>{en?"Edit and export":"Düzenle ve indir"}</button>}
 </section>
}
export function Growth({start,rate}:{start:number;rate:number}){
 const [n,setN]=useState(start),[r,setR]=useState(rate);
 const en=useInterfaceLanguage().language==="en";
 return <section className="nx-tool-card"><label>{en?"Starting users":"Başlangıç"} · {n}<input type="range" min={1} max={Math.max(start*3,5000)} value={n} onChange={e=>setN(+e.target.value)}/></label><label>{en?"Monthly growth":"Aylık büyüme"} · %{r}<input type="range" min={0} max={100} step={0.1} value={r} onChange={e=>setR(+e.target.value)}/></label>
 <InteractiveChart raw={JSON.stringify({title:en?"12 month projection":"12 aylık tahmin",bars:Array.from({length:12},(_,i)=>({label:(en?"Month ":"Ay ")+(i+1),value:Math.round(n*(1+r/100)**(i+1))}))})}/></section>
}
