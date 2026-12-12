import {boundedText,type SearchResult} from "./chat-web-research.ts";
import {extractPageText} from "./public-link-reader.ts";
import {extractRfcSection,requestedRfcSection} from "./rfc-section.ts";

// Static publisher paths only. Do not send user text, session data or credentials.
const guides=[
  {topic:/\bdart\b/i,issuer:/\bnasa\b/i,focus:/\bimpacted\b/i,url:"https://science.nasa.gov/mission/dart/"},
  {topic:/\bhera\b/i,issuer:/\besa\b/i,focus:/\blifted off\b/i,url:"https://www.esa.int/media/hera-asteroid-mission-launches-to-the-sky-on-7-october-2024-en-281550"},
  {topic:/\b(?:webb|jwst)\b/i,issuer:/\b(?:mirror\w*|ayna\w*)\b/i,focus:/primary mirror is/i,url:"https://science.nasa.gov/mission/webb/webbs-mirrors/"},
];

export async function primaryReferences(query:string,signal:AbortSignal,fetcher:typeof fetch):Promise<SearchResult[]>{
  const rfc=requestedRfcSection(query);
  const targets=guides.filter(g=>g.topic.test(query)&&g.issuer.test(query)).map(({url,focus})=>({url,focus}));
  const python=query.match(/\bpython\s*(3\.(?:1[0-9]|[89]))\b/i);
  if(python&&/\basyncio\b/i.test(query)&&/\b(?:taskgroup|create_task|gather|tasks?|wait_for)\b/i.test(query)){
    targets.push({url:"https://docs.python.org/"+python[1]+"/library/asyncio-task.html",focus:/asyncio\.(?:TaskGroup|create_task|gather|wait_for)\b/});
  }
  if(rfc)targets.unshift({url:"https://www.rfc-editor.org/rfc/rfc"+rfc.number+".txt",focus:/./u});
  if(signal.aborted||!targets.length)return [];
  const stop=AbortSignal.any([signal,AbortSignal.timeout(4000)]);
  const rows=await Promise.all(targets.slice(0,2).map(async({url,focus}):Promise<SearchResult[]>=>{
    try{
      const res=await fetcher(url,{signal:stop,redirect:"error",cache:"no-store",credentials:"omit"});
      if(!res.ok){await res.body?.cancel();return [];}
      const raw=await boundedText(res,512*1024,false,stop);
      if(!raw||stop.aborted)return [];
      const type=res.headers.get("content-type")?.split(";")[0].toLowerCase().trim();
      if(rfc&&url.startsWith("https://www.rfc-editor.org/")){
        if(type!=="text/plain")return [];
        const section=extractRfcSection(raw,rfc.section);
        return section?[{url,title:"RFC "+rfc.number+" · "+section.title,excerpt:section.body.replace(/\s+/gu," ").slice(0,1000),coverage:"Resmî RFC bölümü"}]:[];
      }
      if(type!=="text/html")return [];
      const doc=extractPageText(raw,url,true,query);
      if(!doc)return [];
      const at=doc.text.search(focus);
      if(at<0)return [];
      const start=Math.max(0,at-200);
      return [{url,title:doc.title,excerpt:doc.text.slice(start,start+1000),coverage:"Resmî belge metni"}];
    }catch{return []}
  }));
  return signal.aborted?[]:rows.flat();
}
