export type LearningKind="quiz"|"cards"|"plan";
export type LearningRecord={id:string;kind:LearningKind;topic:string;at:number;done:number;total:number;minutes:number};
export const LEARNING_LIMIT=200;
const idPattern=/^[a-zA-Z0-9_-]{1,80}$/;
const accountPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function learningKey(account:string):string{
 if(!accountPattern.test(account))throw Error("account");
 return "nexus-learning-v1:"+account.toLowerCase();
}
export function validateLearningRecord(value:unknown):LearningRecord|null{
 if(!value||typeof value!=="object")return null;
 const r=value as Partial<LearningRecord>;
 if(typeof r.id!=="string"||!idPattern.test(r.id)||!["quiz","cards","plan"].includes(r.kind??"")||typeof r.topic!=="string"||!r.topic.trim()||r.topic.length>100||/[\u0000-\u001f\u007f]/.test(r.topic))return null;
 const {at,done,total,minutes}=r;
 if(typeof at!=="number"||!Number.isSafeInteger(at)||at<0||at>8640000000000000||typeof done!=="number"||!Number.isInteger(done)||done<0||typeof total!=="number"||!Number.isInteger(total)||total<1||total>60||done>total||typeof minutes!=="number"||!Number.isInteger(minutes)||minutes<0||minutes>1260||(r.kind!=="plan"&&minutes!==0))return null;
 return {id:r.id,kind:r.kind as LearningKind,topic:r.topic.trim(),at,done,total,minutes};
}
export function readLearningHistory(raw:string|null):LearningRecord[]{
 if(!raw||raw.length>200000)return [];
 try{
  const parsed:unknown=JSON.parse(raw);
  if(!Array.isArray(parsed)||parsed.length>LEARNING_LIMIT)return [];
  const seen=new Set<string>(),out:LearningRecord[]=[];
  for(const item of parsed){const r=validateLearningRecord(item);if(r&&!seen.has(r.id)){seen.add(r.id);out.push(r)}}
  return out.sort((a,b)=>b.at-a.at);
 }catch{return []}
}
export function upsertLearningRecord(records:LearningRecord[],candidate:LearningRecord):LearningRecord[]{
 const r=validateLearningRecord(candidate);if(!r)throw Error("record");
 return [r,...records.filter(x=>x.id!==r.id)].sort((a,b)=>b.at-a.at).slice(0,LEARNING_LIMIT);
}
export function summarizeLearning(records:LearningRecord[]){
 const quizzes=records.filter(x=>x.kind==="quiz"),cards=records.filter(x=>x.kind==="cards"),plans=records.filter(x=>x.kind==="plan");
 const sum=(items:LearningRecord[],key:"done"|"total"|"minutes")=>items.reduce((n,x)=>n+x[key],0);
 const latestByTopic=new Map<string,LearningRecord>();
 for(const r of [...quizzes].sort((a,b)=>b.at-a.at)){const key=r.topic.normalize("NFKC").toLocaleLowerCase("tr");if(!latestByTopic.has(key))latestByTopic.set(key,r)}
 return {attempts:quizzes.length,quizCorrect:sum(quizzes,"done"),quizTotal:sum(quizzes,"total"),knownCards:sum(cards,"done"),reviewedCards:sum(cards,"total"),completedSessions:sum(plans,"done"),plannedSessions:sum(plans,"total"),minutes:sum(plans,"minutes"),topics:[...latestByTopic.values()].map(r=>({topic:r.topic,correct:r.done,total:r.total,percent:Math.round(r.done/r.total*100)})).sort((a,b)=>a.percent-b.percent)};
}
