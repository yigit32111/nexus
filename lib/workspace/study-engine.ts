export type StudyCard = {term:string;definition:string};
export type StudyQuestion = {cardIndex:number;prompt:string;options:string[];correctIndex:number};
export type StudyRating = "again"|"known";
export const MAX_STUDY_CARDS=60;
export const MAX_STUDY_TEXT=24000;

// One card per line, separated by a tab. Reject ambiguous or duplicate entries rather than silently losing notes.
export function parseStudyCards(raw:string):StudyCard[]{
 if(raw.length>MAX_STUDY_TEXT||raw.includes("\0"))throw Error("size");
 const rows=raw.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
 if(!rows.length||rows.length>MAX_STUDY_CARDS)throw Error("count");
 const cards:StudyCard[]=[],seen=new Set<string>();
 for(const row of rows){
  const parts=row.split("\t");
  if(parts.length!==2)throw Error("format");
  const [term,definition]=parts.map(part=>part.trim());
  if(!term||!definition||term.length>160||definition.length>800)throw Error("format");
  const key=term.normalize("NFKC").toLowerCase();
  if(seen.has(key))throw Error("duplicate");
  seen.add(key);cards.push({term,definition});
 }
 return cards;
}

function shuffle<T>(items:T[],random:()=>number):T[]{
 const out=items.slice();
 for(let i=out.length-1;i>0;i--){
  const j=Math.max(0,Math.min(i,Math.floor(random()*(i+1))));
  [out[i],out[j]]=[out[j],out[i]];
 }
 return out;
}

// Use only the learner's own definitions. No invented facts, no duplicate answer options.
export function createStudyQuiz(cards:StudyCard[],random:()=>number=Math.random):StudyQuestion[]{
 const unique=new Set(cards.map(c=>c.definition));
 if(unique.size<4)throw Error("quiz-count");
 return shuffle(cards.map((card,cardIndex)=>{
  const alternatives=shuffle([...unique].filter(value=>value!==card.definition),random).slice(0,3);
  const options=shuffle([card.definition,...alternatives],random);
  return {cardIndex,prompt:card.term,options,correctIndex:options.indexOf(card.definition)};
 }),random);
}

export function studyScore(questions:StudyQuestion[],answers:Readonly<Record<number,number>>){
 let correct=0,answered=0;
 questions.forEach((question,i)=>{
  const answer=answers[i];
  if(!Number.isInteger(answer)||answer<0||answer>=question.options.length)return;
  answered++;if(answer===question.correctIndex)correct++;
 });
 return {correct,answered,total:questions.length,percent:answered?Math.round(correct/answered*100):0};
}

export function reviewQueue(cards:StudyCard[],ratings:Readonly<Record<number,StudyRating>>):number[]{
 return cards.map((_,i)=>i).filter(i=>ratings[i]!=="known");
}
