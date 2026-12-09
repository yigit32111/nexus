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
  return text&&visible.has(line)?[line]:[];
 }))];
 const lexical=relevantMemory(records.join("\n"),query).split("\n").filter(Boolean);
 return [...new Set([...lexical.filter(line=>records.includes(line)),...records])].slice(0,8);
}
export async function semanticMemory(args:{saved:unknown;current:string;query:string;key:string;signal:AbortSignal;reserve:(cost:number)=>Promise<boolean>;fetcher?:typeof fetch}){
 const fallback=relevantMemory(args.current,args.query);
 try{
  const candidates=memoryCandidates(args.saved,args.current,args.query);
  if(!candidates.length||args.signal.aborted||!await args.reserve(reservationFor("knowledge")).catch(()=>false)||args.signal.aborted)return fallback;
  const result=await runSpecial({kind:"knowledge",query:args.query.slice(0,400),documents:candidates},args.key,args.signal,args.fetcher);
  if(!result.ok||result.kind!=="knowledge")return fallback;
  // Embedding similarity is a relevance hint, not a newly inferred fact.
  const matched=result.matches.filter(r=>r.similarity>=0.45&&candidates.includes(r.text)).map(r=>r.text);
  return [...new Set([...fallback.split("\n").filter(Boolean),...matched])].slice(0,8).join("\n").slice(0,3000);
 }catch{return fallback;}
}
