import type {StudyCard,StudyQuestion} from "./study-engine.ts";
export type PracticeItem={attempts:number;correct:number;streak:number;lastCorrect:boolean|null};
export type PracticeState={items:PracticeItem[];queue:number[];attempts:number;limit:number};
export function createPractice(cards:StudyCard[]):PracticeState{
 if(cards.length<4||cards.length>60||new Set(cards.map(c=>c.definition)).size<4)throw Error("practice-count");
 return {items:cards.map(()=>({attempts:0,correct:0,streak:0,lastCorrect:null})),queue:cards.map((_,i)=>i),attempts:0,limit:Math.min(120,cards.length*4)};
}
export function practiceQuestion(cards:StudyCard[],state:PracticeState,random:()=>number=Math.random):StudyQuestion|null{
 const index=state.queue[0];
 if(index===undefined||state.attempts>=state.limit)return null;
 const card=cards[index],item=state.items[index];
 if(!card||!item)throw Error("practice-state");
 const options=[...new Set(cards.map(c=>c.definition))].filter(x=>x!==card.definition);
 function shuffle<T>(input:T[]):T[]{
  const out=input.slice();
  for(let i=out.length-1;i>0;i--){const j=Math.max(0,Math.min(i,Math.floor(random()*(i+1))));[out[i],out[j]]=[out[j],out[i]]}
  return out;
 }
 const answers=shuffle([card.definition,...shuffle(options).slice(0,item.lastCorrect===false?2:3)]);
 return {cardIndex:index,prompt:card.term,options:answers,correctIndex:answers.indexOf(card.definition)};
}
export function answerPractice(state:PracticeState,index:number,correct:boolean):PracticeState{
 if(state.attempts>=state.limit||state.queue[0]!==index||!state.items[index])return state;
 const old=state.items[index];
 const item={attempts:old.attempts+1,correct:old.correct+(correct?1:0),streak:correct?old.streak+1:0,lastCorrect:correct};
 const items=state.items.map((v,i)=>i===index?item:v),queue=state.queue.slice(1),attempts=state.attempts+1;
 if(item.streak<2&&item.attempts<4&&attempts<state.limit){
  if(correct)queue.push(index);
  else queue.splice(Math.min(2,queue.length),0,index);
 }
 return {items,queue:attempts>=state.limit?[]:queue,attempts,limit:state.limit};
}
export function practiceSummary(state:PracticeState){
 return {attempts:state.attempts,correct:state.items.reduce((n,i)=>n+i.correct,0),mastered:state.items.filter(i=>i.streak>=2).length,unseen:state.items.filter(i=>i.attempts===0).length,total:state.items.length,review:state.items.flatMap((item,index)=>item.streak<2?[index]:[])};
}
