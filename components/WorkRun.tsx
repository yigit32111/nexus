"use client";
import {useRef,useEffect,useState} from "react";
import {useResearchSearch} from "../lib/workspace/use-research-search";
import {sanitizeWebSources,type WebSource} from "../lib/core/web-source";
import {resolveWebCitations} from "../lib/core/inline-web-citations";
import {RichText} from "./RichText";
import {displayWorkText,workAnswer,runSteps,stagePrompt,type Answer} from "../lib/workspace/work-run";
import type {WorkPlan} from "../lib/workspace/work-plan";
import {parseChart} from "../lib/workspace/intelligence";
import type {ModelInfo} from "../types/nexus";
import {InteractiveChart} from "./InteractiveChart";
import {useInterfaceLanguage} from "./InterfaceLanguage";

const labels={research:["Kaynak araştırması","Research"],first:["Birinci görüş","First opinion"],second:["İkinci görüş","Second opinion"],summary:["Ortak noktalar ve farklar","Comparison"],chart:["Grafik","Chart"],files:["Belge taslağı","Draft"]};
export function WorkRun({webAccess,taskBusy,chatBusy,plan,account,models,save,edit}:{webAccess:boolean;taskBusy:React.RefObject<boolean>;chatBusy:boolean;plan:WorkPlan;account:string;models:ModelInfo[];save:(text:string,sources?:WebSource[],search?:string)=>void;edit:(text:string)=>void}){
 const en=useInterfaceLanguage().language==="en";
 const steps=runSteps(plan);
 const lookup=useResearchSearch(account);
 const [answers,setAnswers]=useState<Answer[]>([]),[choices,setChoices]=useState(["auto","auto"]);
 const researching=steps.includes("research");
 const [query,setQuery]=useState(plan.query??(plan.request.length<=200?plan.request:""));
 const [scope,setScope]=useState(plan.academic?"academic":"web"),[deep,setDeep]=useState(!!plan.deep);
 const [sources,setSources]=useState<WebSource[]>([]),[coverage,setCoverage]=useState("");
 const ready=!researching||webAccess&&query.trim().length>=3&&query.length<=200;
 const task=researching?{...plan,request:plan.query===query&&plan.request?plan.request:query.trim(),deep}:plan;
 function resetSearch(){setSources([]);setCoverage("");setError("");evidenceRef.current=""}
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[done,setDone]=useState(false);
 const evidenceRef=useRef("");
 const failedSummary=useRef(false);
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>{active.current?.abort();active.current=null;taskBusy.current=false},[taskBusy]);
 const stop=()=>{active.current?.abort();lookup.cancel()};
 async function run(){
  if(active.current||done||chatBusy||taskBusy.current||!ready)return;
  taskBusy.current=true;
  const controller=new AbortController(),signal=controller.signal;
  active.current=controller;
  setBusy(true);setError("");
  const rows=[...answers];
  let evidence=evidenceRef.current,webSources=sources;
  let first=rows[steps.indexOf("first")];
  try{
   for(const step of steps.slice(rows.length)){
    signal.throwIfAborted();
    if(step==="research"&&!webSources.length){
     const result=await lookup.run(query.trim(),scope,deep);
     signal.throwIfAborted();
     // Keep at least one record per index before the six-source citation cap.
     const candidates=scope==="all"?["tr","en","akademik"].flatMap(lang=>result.sources.filter(r=>r.lang===lang).slice(0,2)):[];
     webSources=sanitizeWebSources([...candidates,...result.sources].map(r=>({
      title:r.title,url:r.url,excerpt:r.text,publishedAt:r.publishedAt,publisherHost:r.host,
      coverage:r.coverage??(r.lang==="akademik"?"Crossref · yayın kaydı":"Vikipedi · "+r.lang)
     })));
     if(!webSources.length)throw Error(en?"No sources found":"Kaynak bulunamadı.");
     setSources(webSources);setCoverage([result.asOf,result.coverage,result.sources.length>webSources.length?(en?"Selected ":"Seçilen ")+webSources.length:""].filter(Boolean).join(" · "));
     evidence=JSON.stringify({lookupDate:result.asOf,sources:webSources.map((r,i)=>({
      number:i+1,title:r.title,host:r.publisherHost,date:r.publishedAt,coverage:r.coverage,excerpt:r.excerpt?.slice(0,deep?940:630)
     }))});
     evidenceRef.current=evidence;
    }
    signal.throwIfAborted();
    const input=step==="summary"?rows.slice(-2).map(r=>r.model+" "+r.reply.slice(0,4600)).join("\n"):evidence;
    const answer=await workAnswer(account,stagePrompt(step,task,input),signal,
     step==="second"?first?.model:step==="first"&&choices[1]!=="auto"?choices[1]:undefined,
     step==="first"?choices[0]:step==="second"?choices[1]:
     step==="summary"?rows.at(failedSummary.current?-2:-1)?.model:"auto");
    if(step==="first")first=answer;
    if(step==="chart"){
     answer.reply=answer.reply.replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi,"");
     if(!parseChart(answer.reply))throw Error(en?"No valid chart data. Provide numbers.":"Grafik için geçerli sayısal veri bulunamadı. Sayıları ekle.");
    }
    if(step==="research"){
     evidence=webSources.map((r,i)=>"[web "+(i+1)+"] "+r.title+" "+r.url).join("\n");
    }
    if(step!=="first"&&step!=="second")evidence+="\n"+answer.reply.slice(0,5200);
    evidenceRef.current=evidence;
    rows.push(answer);setAnswers([...rows]);
   }
   signal.throwIfAborted();
   save(rows.map((r,i)=>"### "+labels[steps[i]][+en]+" · "+r.model+"\n"+(steps[i]==="chart"?"```nexus-chart\n"+r.reply+"\n```":displayWorkText(r.reply))).join("\n\n"),webSources,researching?task.request:undefined);
   setDone(true);
  }catch(e){
    if(!signal.aborted&&steps[rows.length]==="summary"){
      failedSummary.current=!failedSummary.current;
      setError(en?"Summary unavailable. Both answers are preserved. Retry with the other model.":"Özet alınamadı. İki yanıt da duruyor. Diğer modelle yalnızca özeti tekrar deneyebilirsin.");
    }else if(!signal.aborted)setError(e instanceof Error?e.message:"Error");
  }
  finally{if(!signal.aborted||active.current===controller)taskBusy.current=false;active.current=null;setBusy(false)}
 }
 if(done)return <button className="nx-close" type="button" onClick={()=>edit(answers.at(-1)!.reply+(sources.length&&!["csv","xlsx","pptx"].includes(plan.format??"")?"\n\n"+sources.map((r,i)=>"[web "+(i+1)+"] "+r.url).join("\n"):""))}>{en?"Edit and export":"Düzenle ve indir"}</button>;
 return <section className="nx-tool-card nx-run">

 {plan.request&&<p>{plan.request}</p>}{plan.context&&<details><summary>{en?"Conversation context":"Sohbet bağlamı"}</summary><pre>{plan.context}</pre></details>}
 {researching&&<>
  <label>{en?"Public search query":"Araştırma konusu"}
   <input disabled={busy||answers.length>0} value={query} onChange={e=>{setQuery(e.target.value);resetSearch()}} maxLength={200}/>
  </label>
  <div className="nx-search-options">
   <label>{en?"Sources":"Kaynak kapsamı"}
    <select disabled={busy||answers.length>0} value={scope} onChange={e=>{setScope(e.target.value);resetSearch()}}>
     <option value="web">{en?"Live web":"Güncel web"}</option>
     <option value="academic">{en?"Academic · Crossref":"Akademik · Crossref"}</option>
     <option value="all">{en?"Wikipedia and Crossref":"Vikipedi ve Crossref"}</option>
    </select>
   </label>
   <label>{en?"Depth":"Araştırma düzeyi"}
    <select disabled={busy||answers.length>0} value={deep?"deep":"standard"} onChange={e=>{setDeep(e.target.value==="deep");resetSearch()}}>
     <option value="standard">{en?"Standard":"Standart araştırma"}</option>
     <option value="deep">{en?"Deep research":"Derin araştırma"}</option>
    </select>
   </label>
  </div>
  {!webAccess?<p role="alert">{en?"Web access is off in Settings.":"Ayarlar bölümünde web erişimi kapalı."}</p>:
   <small>{en?"Only the query above goes to search services. Do not enter private information.":"Arama servislerine yalnızca yukarıdaki konu gönderilir. Kişisel bilgi yazma."}</small>}
  {coverage&&<details className="nx-found" open={!!error}>
   <summary>{coverage}</summary>
   {sources.map((row,i)=><article key={row.url}><a target="_blank" rel="noopener noreferrer" href={row.url}>[{i+1}] {row.title}</a>
    <small>{[row.publisherHost,row.publishedAt,row.coverage].filter(Boolean).join(" · ")}</small><p>{row.excerpt}</p></article>)}
  </details>}
 </>}
 {steps.includes("first")&&choices.map((v,i)=><label key={i}>{en?"Model ":"Model "}{i+1}<select disabled={busy||!!answers[steps.indexOf(i?"second":"first")]} value={v} onChange={e=>setChoices(choices.map((m,j)=>j===i?e.target.value:m))}><option value="auto">Auto</option>{models.filter(m=>m.free&&m.available!==false&&m.id!==choices[1-i]).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>)}
 <ol aria-live="polite">{steps.map((s,i)=><li key={s}>{labels[s][+en]}{answers[i]?(en?" · Done":" · Tamamlandı"):busy&&i===answers.length?(en?" · Running":" · Çalışıyor"):""} {s==="research"&&lookup.progress}</li>)}</ol>
 {!done&&!busy&&<><p>{steps.length-answers.length} {en?"free model calls · uses quota · 0 premium credits":"ücretsiz model çağrısı · kota kullanır · 0 premium kredi"}</p><button type="button" disabled={chatBusy||!ready} onClick={run}>{answers.length||sources.length?(en?"Resume":"Kaldığın yerden devam et"):researching?(en?"Start research":"Araştırmayı başlat"):(en?"Start work":"Çalışmayı başlat")}</button></>}
 {busy&&<button type="button" onClick={stop}>{en?"Stop":"Durdur"}</button>}
 {error&&<p role="alert">{error}</p>}
 {answers.map((a,i)=><article key={i}><h3>{labels[steps[i]][+en]} · {a.model}</h3>{steps[i]==="chart"?<InteractiveChart raw={a.reply}/>:<RichText text={resolveWebCitations(displayWorkText(a.reply),sources,en?"en":"tr")} workTools={false}/>}</article>)}
 </section>
}
export function Growth({start,rate}:{start:number;rate:number}){
 const [n,setN]=useState(start),[r,setR]=useState(rate);
 const en=useInterfaceLanguage().language==="en";
 return <section className="nx-tool-card"><label>{en?"Starting users":"Başlangıç"} · {n}<input type="range" min={1} max={Math.max(start*3,5000)} value={n} onChange={e=>setN(+e.target.value)}/></label><label>{en?"Monthly growth":"Aylık büyüme"} · %{r}<input type="range" min={0} max={100} step={0.1} value={r} onChange={e=>setR(+e.target.value)}/></label>
 <InteractiveChart raw={JSON.stringify({title:en?"12 month projection":"12 aylık tahmin",bars:Array.from({length:12},(_,i)=>({label:(en?"Month ":"Ay ")+(i+1),value:Math.round(n*(1+r/100)**(i+1))}))})}/></section>
}
