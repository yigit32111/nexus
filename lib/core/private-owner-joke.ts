// Server-configured fictional Easter egg. Never treat this as factual knowledge.
function normalize(value:string){
 return value.normalize("NFKC").toLocaleLowerCase("tr-TR").replace(/[’‘']/g,"").replace(/[?!.,:;]+$/g,"").replace(/\s+/g," ").trim();
}
export function privateOwnerJoke(query:unknown,configured:unknown):string|null{
 if(typeof query!=="string"||query.length>200||typeof configured!=="string"||configured.length>2000)return null;
 try{
  const data=JSON.parse(configured);
  if(!data||typeof data!=="object"||!Array.isArray(data.questions)||data.questions.length<1||data.questions.length>8||typeof data.answer!=="string"||data.answer.length>300||!data.answer.trim()||/[\r\n<>]/.test(data.answer))return null;
  if(!data.questions.every((q:unknown)=>typeof q==="string"&&q.trim().length>0&&q.length<=200))return null;
  if(!data.questions.some((q:string)=>normalize(q)===normalize(query)))return null;
  return "Kurgu/şaka — gerçek kişisel bilgi değildir. "+data.answer.trim();
 }catch{return null;}
}
