export type StudySession={id:number;day:number;subject:string;minutes:number;breakMinutes:number};
export function buildStudyPlan(subjects:string[],days:number,minutesPerDay:number):StudySession[]{
 const clean=[...new Set(subjects.map(s=>s.trim()).filter(Boolean))];
 if(clean.length<1||clean.length>12||clean.some(s=>s.length>100))throw Error("subjects");
 if(!Number.isInteger(days)||days<1||days>7||!Number.isInteger(minutesPerDay)||minutesPerDay<15||minutesPerDay>180)throw Error("schedule");
 const sessions:StudySession[]=[];
 let cursor=0;
 for(let day=1;day<=days;day++){
  // The daily budget includes breaks; never create a final fragment under 15 minutes.
  let remaining=minutesPerDay;
  while(remaining>=15){
   const minutes=remaining<=40?remaining:25;
   remaining-=minutes;
   const breakMinutes=remaining>=20?5:0;
   remaining-=breakMinutes;
   sessions.push({id:sessions.length,day,subject:clean[cursor++%clean.length],minutes,breakMinutes});
  }
 }
 return sessions;
}
export function planProgress(sessions:StudySession[],completed:ReadonlySet<number>){
 const valid=sessions.filter(s=>completed.has(s.id));
 return {completed:valid.length,total:sessions.length,minutes:valid.reduce((sum,s)=>sum+s.minutes,0),plannedMinutes:sessions.reduce((sum,s)=>sum+s.minutes,0)};
}
