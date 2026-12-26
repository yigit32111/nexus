import {projectLabel,projectSelection} from "./project-label.ts";
import {foldIntent} from "./local-intent.ts";
import type {IntegratedResearch} from "./integrated-web-search.ts";
import type {WebSource} from "./web-source.ts";

const technologies=["Next.js","TypeScript","Supabase","Redis","OpenRouter","SSE","PostgreSQL","WebSocket","Python","Docker"];
function projects(memory:unknown){
 if(typeof memory!=="string")return [];
 return memory.slice(0,24000).split("\n").flatMap(line=>{
  if(!line.startsWith("• [Proje] "))return [];
  const label=projectLabel(line.slice("• [Proje] ".length)).label;
  return label?[{label,line}]:[];
 });
}
// Start from a fixed vocabulary. No user text is interpolated into the public query.
export function hostingQuery(query:string,memory:unknown,consent:boolean){
 const q=foldIntent(query);
 if(!/\b(hosting|barindirma)\b/.test(q)||!/\b(icin|for|proje\w*|project)\b/.test(q))return;
 const records=consent?projects(memory):[];
 const {matches}=projectSelection(q,records.map(r=>r.label));
 const rows=records.filter(r=>matches.has(r.label)).map(r=>r.line);
 const terms=new Set(foldIntent(query+" "+rows.join(" ")).match(/[a-z]+(?:\.[a-z]+)?/g));
 return [...technologies.filter(t=>terms.has(foldIntent(t))),"hosting streaming pricing"].join(" ");
}
export function researchKey(r:IntegratedResearch,multi:boolean,provider:string){
 return JSON.stringify(["research-v9",r.query.normalize("NFC").trim().replace(/\s+/g," "),r.topic,r.fresh,r.manual,r.newsWindow,multi,r.locale,r.mode,provider,"Europe/Istanbul"]);
}
export function localEvidenceTTL(query:string){
 const q=foldIntent(query);
 if(/price|pricing|kur\b|fiyat|borsa/.test(q))return 45000;
 if(/haber|news/.test(q))return 180000;
 if(/api|docs|dokuman/.test(q))return 3600000;
 if(/urun|product/.test(q))return 900000;
 return 21600000;
}

type Flight={controller:AbortController;readers:number;pending:Promise<WebSource[]>};
const flights=new Map<string,Flight>();
export function searchInProgress(account:string,key:string){
 return flights.has(JSON.stringify([account,key]));
}
export async function coalesceSearch(account:string,key:string,signal:AbortSignal,read:(s:AbortSignal)=>Promise<WebSource[]>){
 if(signal.aborted)return [];
 const id=JSON.stringify([account,key]);
 let flight=flights.get(id);
 if(!flight){
  if(!account||!key||id.length>5000||flights.size>=100)return read(signal);
  const controller=new AbortController();
  const pending=Promise.resolve().then(()=>controller.signal.aborted?[]:read(controller.signal))
   .finally(()=>{if(flights.get(id)?.controller===controller)flights.delete(id);});
  flight={controller,pending,readers:0};flights.set(id,flight);
 }
 flight.readers++;
 const stop=Promise.withResolvers<WebSource[]>();
 const abort=()=>stop.resolve([]);
 signal.addEventListener("abort",abort,{once:true});
 try{
  const rows=await Promise.race([flight.pending,stop.promise]);
  return signal.aborted?[]:rows.map(row=>({...row}));
 }finally{
  signal.removeEventListener("abort",abort);
  if(--flight.readers===0&&flights.get(id)===flight){
   flights.delete(id);flight.controller.abort();
  }
 }
}

// Local records can veto a lookup, never add arbitrary words to it.
export function referencesPrivateProject(query:string,memory:unknown){
 const q=foldIntent(query);
 if(/\b(?:projem\w*|my project|our project|private repository|gizli proje)\b/.test(q))return true;
 return projectSelection(q,projects(memory).map(r=>r.label)).mentioned;
}
