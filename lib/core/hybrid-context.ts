type Passage={docId?:string;fileName:string;content:string};
const key=(p:Passage)=>p.docId??p.fileName;
const normalized=(p:Passage)=>p.content.normalize("NFC").replace(/\s+/gu," ").trim();
/** Inputs must already be scoped to the verified account, document, and content hash.
 * Combine ranks once per list. Suppress nested copies within one document only. */
export function hybridContext(lexical:readonly Passage[],vectors:readonly Passage[]){
 const pool=new Map<string,Passage & {score:number;canonical:string}>();
 for(const list of [lexical,vectors]){
  const seen=new Set<string>();
  list.slice(0,12).forEach((p,i)=>{
   const canonical=normalized(p);
   const id=JSON.stringify([key(p),canonical]);
   if(!canonical||seen.has(id))return;
   seen.add(id);
   pool.set(id,{...p,canonical,score:(pool.get(id)?.score??0)+1/(10+i)});
  });
 }
 const selected:Array<Passage & {score:number;canonical:string}>=[];
 for(const item of [...pool.values()].sort((a,b)=>b.score-a.score)){
  const same=selected.filter(p=>key(p)===key(item));
  if(same.length>=2||same.some(p=>p.canonical.length>=100&&item.canonical.length>=100&&
    (p.canonical.includes(item.canonical)||item.canonical.includes(p.canonical))))continue;
  selected.push(item);
  if(selected.length===4)break;
 }
 return selected.map(({docId,fileName,content,score})=>({docId,fileName,content,score}));
}
