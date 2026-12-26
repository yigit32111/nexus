import {sensitiveMemory} from "../workspace/memory-lifecycle.ts";
import {foldIntent} from "../core/local-intent.ts";
import {relevantMemory} from "../workspace/intelligence.ts";
import {runSpecial,reservationFor} from "./openai-special.ts";

type SavedMemory={text?:unknown;category?:unknown;approved?:unknown};
const categories=new Set(["Profil","Tercih","Hedef","Proje","Diğer"]);
/** Use only approved records present in both current client state and verified account settings. */
export function memoryCandidates(saved:unknown,current:string,query:string){
 if(!Array.isArray(saved)||!query.trim())return [];
 const visible=new Set(current.slice(0,24000).split("\n").map(s=>s.trim()));
 const records=[...new Set(saved.slice(0,100).flatMap((item:SavedMemory|null)=>{
  if(!item||item.approved!==true||typeof item.text!=="string"||typeof item.category!=="string"||!categories.has(item.category))return [];
  const text=item.text.trim().replace(/\s+/g," ").slice(0,240);
  const line="• ["+item.category+"] "+text;
  return text&&!sensitiveMemory(text)&&visible.has(line)?[line]:[];
 }))];
 const lexical=relevantMemory(records.join("\n"),query).split("\n").filter(Boolean);
 return [...new Set([...lexical.filter(line=>records.includes(line)),...records])].slice(0,8);
}
export async function semanticMemory(args:{saved:unknown;current:string;query:string;key:string;signal:AbortSignal;reserve:(cost:number)=>Promise<boolean>;fetcher?:typeof fetch;observe?:(sample:{ms:number;tokens?:number;failed:boolean;candidates:number})=>void}){
 const fallback=relevantMemory(args.current,args.query);
 try{
  const candidates=memoryCandidates(args.saved,args.current,args.query);
  if(!candidates.length||args.signal.aborted||!await args.reserve(reservationFor("knowledge")).catch(()=>false)||args.signal.aborted)return fallback;
  const started=performance.now();
  let tokens:number|undefined,failed=true;
  const result=await runSpecial({kind:"knowledge",query:args.query.slice(0,400),documents:candidates},args.key,args.signal,args.fetcher,
   count=>{tokens=count;}).then(value=>{failed=!value.ok;return value;})
    .finally(()=>args.observe?.({ms:performance.now()-started,tokens,failed,candidates:candidates.length}));
  if(!result.ok||result.kind!=="knowledge")return fallback;
  // Embedding similarity is a relevance hint, not a newly inferred fact.
  const vector=new Map(result.matches.filter(r=>r.similarity>=0.45&&candidates.includes(r.text)).map(r=>[r.text,r.similarity]));
  const lexical=fallback.split("\n");
  const words=new Set(foldIntent(args.query).match(/[a-z0-9_-]{3,}/g));
  const saved=Array.isArray(args.saved)?args.saved.slice(0,100):[];
  const now=Date.now();
  const ranked=candidates.map(text=>{
    const item=saved.find(r=>r?.approved===true&&typeof r.text==="string"&&"• ["+r.category+"] "+r.text.trim().replace(/\s+/g," ")===text);
    const terms=foldIntent(item?.text??"").match(/[a-z0-9_-]{3,}/g)??[];
    const keyword=lexical.includes(text)?1:0;
    const project=item?.category==="Proje"&&words.has(terms[0]??"")?1:0;
    const importance=item?.category==="Tercih"||project?1:.5;
    const age=Number.isSafeInteger(item?.createdAt)?Math.max(0,now-item.createdAt):Infinity;
    const confidence=item?.approved===true?1:0;
    const score=.35*(vector.get(text)??0)+.2*keyword+.15*project+.1*importance+.1/(1+age/5184000000)+.1*confidence;
    return {text,score,relevant:keyword||vector.has(text)};
  });
  return ranked.filter(r=>r.relevant).sort((a,b)=>b.score-a.score).slice(0,8).map(r=>r.text).join("\n");
 }catch{return fallback;}
}
