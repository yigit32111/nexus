// Only in-process job runners set this symbol. HTTP headers and JSON cannot set it.
const deadlineKey = Symbol("nexus-job-deadline");
export function withJobDeadline<T extends Request>(request:T, deadline:number){
 return Object.assign(request,{[deadlineKey]:deadline});
}
export function remainingTime(request:Request, now:number){
 const deadline=(request as Request & {[deadlineKey]?:number})[deadlineKey];
 return deadline===undefined?Infinity:Math.max(0,deadline-now);
}
export function turnDeadline(expiresAt:string, now:number){
 // Leave time for both an in-flight progress write and the final checkpoint.
 return Math.min(now+220000,Date.parse(expiresAt)-20000);
}
function prefix(text:string,limit:number){
 if(text.length<=limit)return text;
 const last=text.charCodeAt(limit-1);
 return text.slice(0,last>=0xd800&&last<=0xdbff?limit-1:limit);
}
export function turnOutput(content:string,reasoning:string,final:boolean){
 const clipped=content.length>80000;
 const shortened=reasoning.length>40000;
 return {
  content:prefix(content,80000),reasoning:prefix(reasoning,40000),
  ...(final&&clipped?{completionStatus:"length" as const,
   turnNotice:"Yanıt kayıt sınırını aştı. Yalnızca ilk bölüm kaydedildi. Kaldığı yerden devam etmesini isteyebilirsin."}:
   final&&shortened?{turnNotice:"Akıl yürütme metninin yalnızca ilk bölümü kaydedildi."}:{})
 };
}
export function workReplyFits(reply:string){
 return reply.length<=12000;
}
