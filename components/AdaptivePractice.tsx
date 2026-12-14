"use client";
import {useState} from "react";
import {useInterfaceLanguage} from "./InterfaceLanguage";
import {createPractice,practiceQuestion,answerPractice,practiceSummary} from "../lib/workspace/adaptive-study";
import type {StudyCard,StudyQuestion} from "../lib/workspace/study-engine";
import s from "./StudentStudyLab.module.css";

export function AdaptivePractice({cards,exportText}:{cards:StudyCard[];exportText:(text:string)=>void}){
 const {language}=useInterfaceLanguage(),en=language==="en",l=(tr:string,eng:string)=>en?eng:tr;
 const [state,setState]=useState(()=>createPractice(cards));
 const [question,setQuestion]=useState<StudyQuestion|null>(()=>practiceQuestion(cards,createPractice(cards)));
 const [selected,setSelected]=useState<number|null>(null),[finished,setFinished]=useState(false);
 const stats=practiceSummary(state);
 function answer(index:number){
  if(finished||!question||selected!==null||index<0||index>=question.options.length)return;
  setSelected(index);setState(answerPractice(state,question.cardIndex,index===question.correctIndex));
 }
 function next(){if(selected===null||finished)return;const q=practiceQuestion(cards,state);setQuestion(q);setSelected(null);if(!q)setFinished(true)}
 function restart(){const initial=createPractice(cards);setState(initial);setQuestion(practiceQuestion(cards,initial));setSelected(null);setFinished(false)}
 function report(){
  return [l("Uyarlanabilir tekrar raporu","Adaptive practice report"),l("İki ardışık doğru","Two consecutive correct")+": "+stats.mastered+"/"+stats.total,l("Doğru cevap","Correct answers")+": "+stats.correct+"/"+stats.attempts,...cards.map((card,i)=>card.term+" — "+(state.items[i].streak>=2?l("İki ardışık doğru","Two consecutive correct"):state.items[i].attempts===0?l("Henüz sorulmadı","Not yet attempted"):l("Tekrar önerilir","Review suggested")))].join("\n");
 }
 return <section className={s.session}>
  <h3>{l("Uyarlanabilir çalışma","Adaptive practice")}</h3>
  <p>{l("Yanlış cevapladığın kavramlar kısa bir aradan sonra tekrar sorulur. Son yanıtı yanlış olan sorularda üç, diğerlerinde dört seçenek vardır. Her kavramda en fazla dört deneme yapılır. İki ardışık doğru yalnızca bu oturumdaki performansı gösterir.","Missed concepts return after a short gap. Previously missed questions have three choices; others have four. Each concept has at most four attempts. Two consecutive correct answers indicate performance in this session only.")}</p>
  <p role="status">{l("İki ardışık doğru","Two consecutive correct")}: {stats.mastered}/{stats.total} · {l("Deneme","Attempts")}: {stats.attempts}/{state.limit} · {l("Doğru cevap","Correct answers")}: {stats.correct}</p>
  <progress value={stats.mastered} max={stats.total}/>
  {!finished&&question?<><h3>{question.prompt}</h3>
   <div className={s.options}>{question.options.map((option,i)=><button key={i} type="button" aria-pressed={selected===i} disabled={selected!==null} onClick={()=>answer(i)}>{option}</button>)}</div>
   {selected!==null&&<><p role="status">{selected===question.correctIndex?l("Doğru!","Correct!"):l("Doğru cevap: ","Correct answer: ")+question.options[question.correctIndex]}</p><button type="button" onClick={next}>{l("Sonraki soru","Next question")}</button></>}
   <button type="button" onClick={()=>setFinished(true)}>{l("Çalışmayı bitir","Finish practice")}</button>
  </>:<>
   <h3>{l("Çalışma özeti","Practice summary")}</h3>
   <p>{stats.mastered}/{stats.total} {l("kavramda iki ardışık doğru. Bu bir okul notu veya kalıcı öğrenme ölçümü değildir.","concepts answered correctly twice in succession. This is not a school grade or a measure of long-term learning.")}</p>
   {!!stats.review.length&&<><h4>{l("Tekrar önerilen kavramlar","Concepts to review")}</h4><ul>{stats.review.map(i=><li key={i}>{cards[i].term}{state.items[i].attempts===0?" · "+l("Henüz sorulmadı","Not yet attempted"):""}</li>)}</ul></>}
   <div className={s.row}><button type="button" onClick={restart}>{l("Yeni oturum","New session")}</button><button type="button" onClick={()=>exportText(report())}>{l("Raporu belgeye aktar","Export report")}</button></div>
  </>}
 </section>
}
