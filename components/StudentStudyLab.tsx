"use client";
import {useState,useRef,useEffect} from "react";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {createStudyQuiz,parseStudyCards,studyScore,reviewQueue,MAX_STUDY_TEXT,type StudyCard,type StudyQuestion,type StudyRating} from "../lib/workspace/study-engine";
import s from "./StudentStudyLab.module.css";
import {LearningSave} from "./LearningSave";
import {AdaptivePractice} from "./AdaptivePractice";
import {createPractice} from "../lib/workspace/adaptive-study";

export function StudentStudyLab({account,exportText,initialRaw="",onImportConsumed,initialRequest,requestedMode}:{initialRequest?:string;requestedMode?:"quiz"|"cards"|"adaptive";account:string;exportText:(text:string)=>void;initialRaw?:string;onImportConsumed?:()=>void}){
 const {language}=useInterfaceLanguage();const en=language==="en";const l=(tr:string,eng:string)=>en?eng:tr;
 const [raw,setRaw]=useState(initialRaw),[cards,setCards]=useState<StudyCard[]>([]),[mode,setMode]=useState<"cards"|"quiz">("cards"),[index,setIndex]=useState(0),[revealed,setRevealed]=useState(false);
 const [ratings,setRatings]=useState<Record<number,StudyRating>>({}),[queue,setQueue]=useState<number[]>([]),[questions,setQuestions]=useState<StudyQuestion[]>([]),[answers,setAnswers]=useState<Record<number,number>>({}),[error,setError]=useState("");
 const [sessionId,setSessionId]=useState("");
 const [adaptiveCards,setAdaptiveCards]=useState<StudyCard[]|null>(null);
 const fileEpoch=useRef(0);
 const [drafting,setDrafting]=useState(false),[topicRequest,setTopicRequest]=useState(initialRequest??"");
 const draftController=useRef<AbortController|null>(null);
 useEffect(()=>()=>{draftController.current?.abort()},[]);
 async function draftCards(){
  if(draftController.current||!topicRequest.trim())return;
  const controller=new AbortController();draftController.current=controller;setDrafting(true);setError("");
  try{
   const response=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},signal:AbortSignal.any([controller.signal,AbortSignal.timeout(40000)]),body:JSON.stringify({model:"auto",stream:false,comparison:true,preferences:{memoryMode:"off",webAccess:false,webSearch:false,skipResponseCache:true},messages:[{role:"user",content:(language==="en"?"Create 4–12 concise study term-definition pairs for this topic. Return plain TSV only, one literal tab per line, no headings or code fences. If an actual source is missing, do not invent its contents. Topic: ":"Bu konu için 4–12 kısa kavram-tanım çifti üret. Yalnızca düz TSV, satır başına bir gerçek TAB, başlık veya kod bloğu yok. Kaynak yoksa içeriğini uydurma. Konu: ")+topicRequest.trim().slice(0,6000)}]})});
   const data=await response.json();if(!response.ok||data.completionNotice||typeof data.reply!=="string")throw Error(l("Taslak alınamadı.","Draft unavailable."));
   const candidate=data.reply.trim();parseStudyCards(candidate);if(!controller.signal.aborted){fileEpoch.current++;setRaw(candidate);}
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:l("Taslak alınamadı.","Draft unavailable."))}
  finally{if(draftController.current===controller){draftController.current=null;setDrafting(false)}}
 }
 const consumed=useRef(false);
 useEffect(()=>{if(!consumed.current&&initialRaw){consumed.current=true;onImportConsumed?.()}},[initialRaw,onImportConsumed]);
 useEffect(()=>()=>{fileEpoch.current++;},[]);
 const score=studyScore(questions,answers);
 const card=cards[queue[index]],question=questions[index];
 const known=cards.length-reviewQueue(cards,ratings).length;
 function reset(next:StudyCard[],nextMode:"cards"|"quiz"){
  const nextQuestions=nextMode==="quiz"?createStudyQuiz(next):[];
  setAdaptiveCards(null);setSessionId(crypto.randomUUID());setCards(next);setMode(nextMode);setIndex(0);setRevealed(false);setRatings({});setQueue(next.map((_,i)=>i));setQuestions(nextQuestions);setAnswers({});setError("");
 }
 function start(nextMode:"cards"|"quiz"){
  try{reset(parseStudyCards(raw),nextMode)}catch(e){const code=e instanceof Error?e.message:"";setError(code==="quiz-count"?l("Test için en az dört farklı tanım gerekli.","A quiz needs at least four distinct definitions."):code==="duplicate"?l("Tekrarlanan kavramları kaldır.","Remove duplicate terms."):l("1–60 satır kullan. Her satırda kavram ve tanımı bir TAB ile ayır (kavram en fazla 160, tanım 800 karakter).","Use 1–60 lines, each with a term and definition separated by a TAB (max 160 and 800 characters)."))}
 }
 function startAdaptive(){
  try{
   const next=parseStudyCards(raw);createPractice(next);
   setSessionId(crypto.randomUUID());setCards([]);setAdaptiveCards(next);setError("");
  }catch{setError(l("Uyarlanabilir çalışma için en az dört farklı kavram ve tanım içeren geçerli notlar gir.","Adaptive practice requires valid notes with at least four distinct terms and definitions."))}
 }
 function rate(rating:StudyRating){if(!card||!revealed)return;setRatings(prev=>({...prev,[queue[index]]:rating}));setRevealed(false);setIndex(i=>i+1)}
 function retry(){const next=reviewQueue(cards,ratings);setQueue(next);setIndex(0);setRevealed(false);}
 function report(){return mode==="quiz"?questions.map((q,i)=>q.prompt+"\n"+l("Cevabın: ","Your answer: ")+(q.options[answers[i]]??"—")+"\n"+l("Doğru: ","Correct: ")+q.options[q.correctIndex]).join("\n\n"):cards.map((c,i)=>c.term+"\t"+c.definition+"\t"+(ratings[i]==="known"?l("Biliyorum","Known"):l("Tekrar","Review"))).join("\n")}
 return <section className={"nx-tool-card "+s.lab}>
  <h2>{l("Öğrenme laboratuvarı","Study lab")}</h2><p>{l("Kendi notlarından bilgi kartları ve çoktan seçmeli sınav oluştur. Bu araç tarayıcıda çalışır; model isteği göndermez. Notlar ve kaydetmediğin oturum sonuçları bu sayfadan ayrıldığında kaybolur.","Create flashcards and multiple-choice quizzes from your notes. This runs in the browser without model requests. Notes and unsaved session results are lost when leaving this page.")}</p>
  <p>{l("AI ile hazırlanmış kartları kullanıyorsan önce kaynağa göre doğrula.","If you use AI-generated cards, check them against the source first.")}</p>
  {initialRequest&&<><p>{requestedMode==="adaptive"?l("İstenen çalışma: uyarlanabilir tekrar.","Requested: adaptive practice."):requestedMode==="cards"?l("İstenen çalışma: bilgi kartları.","Requested: flashcards."):l("İstenen çalışma: sınav.","Requested: quiz.")}</p><label>{l("Çalışılacak konu","Study topic")}<input value={topicRequest} maxLength={6000} disabled={drafting} onChange={e=>setTopicRequest(e.target.value)}/></label><button type="button" disabled={drafting||!topicRequest.trim()} onClick={()=>void draftCards()}>{l("AI ile kart taslağı hazırla","Generate card draft with AI")}</button>{drafting&&<button type="button" onClick={()=>draftController.current?.abort()}>{l("Durdur","Stop")}</button>}<small>{l("Model kotası kullanılır. Taslağı kontrol edip istediğin çalışma türünü başlat.","Uses model quota. Review the draft before starting practice.")}</small></>}
  <label>{l("Kavram ve tanımlar (TAB ile ayır)","Terms and definitions (TAB separated)")}<textarea value={raw} maxLength={MAX_STUDY_TEXT} rows={5} placeholder={l("Örnek: Hücre\tCanlıların temel yapı birimi","Example: Cell\tThe basic unit of life")} onChange={e=>{fileEpoch.current++;setRaw(e.target.value);setError("")}}/></label>
  <label>{l("TXT / TSV notu aç","Open TXT / TSV notes")}<input type="file" accept=".txt,.tsv,text/plain,text/tab-separated-values" onChange={async e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;const epoch=++fileEpoch.current;try{if(file.size>96000)throw Error();const value=await file.text();if(value.length>MAX_STUDY_TEXT||value.includes("\0"))throw Error();if(epoch===fileEpoch.current){setRaw(value);setError("")}}catch{if(epoch===fileEpoch.current)setError(l("Not dosyası okunamadı veya çok büyük.","Could not read notes or file too large."))}}}/></label>
  <div className={s.row}><button type="button" disabled={!raw.trim()} onClick={()=>start("cards")}>{l("Bilgi kartlarını başlat","Start flashcards")}</button><button type="button" disabled={!raw.trim()} onClick={()=>start("quiz")}>{l("Sınavı başlat","Start quiz")}</button><button type="button" disabled={!raw.trim()} onClick={startAdaptive}>{l("Uyarlanabilir çalışma","Adaptive practice")}</button></div>
  {error&&<p role="alert">{error}</p>}
  {adaptiveCards&&<AdaptivePractice key={sessionId} cards={adaptiveCards} exportText={exportText}/>}
  {!!cards.length&&<div className={s.session}>
   {mode==="cards"?<>
    <p role="status">{l("Bilinen","Known")}: {known}/{cards.length} · {l("Bu tur","This round")}: {Math.min(index,queue.length)}/{queue.length}</p><progress value={known} max={cards.length}/>
    {card?<><h3>{card.term}</h3>{revealed?<><p className={s.answer}>{card.definition}</p><div className={s.row}><button type="button" onClick={()=>rate("again")}>{l("Tekrar çalış","Review again")}</button><button type="button" onClick={()=>rate("known")}>{l("Biliyorum","I know it")}</button></div></>:<button type="button" onClick={()=>setRevealed(true)}>{l("Cevabı göster","Reveal answer")}</button>}</>:<><h3>{l("Tur tamamlandı","Round finished")}</h3><button type="button" disabled={known===cards.length} onClick={retry}>{l("Eksik kartları tekrar et","Review remaining cards")}</button></>}
   </>:<>
    <p role="status">{l("Yanıtlanan","Answered")}: {score.answered}/{score.total} · {l("Doğru","Correct")}: {score.correct}</p><progress value={score.answered} max={score.total}/>
    {question?<><h3>{index+1}. {question.prompt}</h3><div className={s.options}>{question.options.map((option,i)=><button key={i} type="button" aria-pressed={answers[index]===i} disabled={answers[index]!==undefined} onClick={()=>setAnswers(prev=>prev[index]===undefined?{...prev,[index]:i}:prev)}>{option}</button>)}</div>{answers[index]!==undefined&&<><p role="status">{answers[index]===question.correctIndex?l("Doğru!","Correct!"):l("Doğru yanıt: ","Correct answer: ")+question.options[question.correctIndex]}</p><button type="button" onClick={()=>setIndex(i=>i+1)}>{l("Sonraki","Next")}</button></>}</>:<><h3>{l("Sonuç","Result")}: %{score.percent}</h3><p>{score.correct}/{score.total} {l("doğru","correct")}</p><button type="button" onClick={()=>reset(cards,"quiz")}>{l("Yeni soru sırası","New question order")}</button></>}
   </>}
   {sessionId&&((mode==="quiz"&&score.answered===score.total&&score.total>0)||(mode==="cards"&&index>=queue.length))&&<LearningSave key={sessionId} account={account} id={sessionId} kind={mode} done={mode==="quiz"?score.correct:known} total={mode==="quiz"?score.total:cards.length}/>}
   <button type="button" onClick={()=>exportText(report())}>{l("Çalışmayı belgeye aktar","Export study report")}</button>
  </div>}
 </section>
}
