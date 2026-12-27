import {hasWorkAccess,workRequired} from "../../../lib/billing/work-access";
import {gatherEvidence} from "../../../lib/chat/research-orchestrator";
import {integratedResearchRequest} from "../../../lib/core/integrated-web-search";
import {automaticIntelligence} from "../../../lib/core/automatic-intelligence";
import {readStanding} from "../../../lib/core/league-table";
import {unsafeEvidence} from "../../../lib/core/evidence-safety";
import {dayKey} from "../../../lib/core/news-freshness";
import {matchesChatOwner} from "../../../lib/chat/turn-ownership";
import {wantsCurrentWeb} from "../../../lib/workspace/work-message";
import {boundedText} from "../../../lib/core/chat-web-research";
import {boundedEvidencePrefix} from "../../../lib/core/evidence-boundaries";
import {researchTitle,safeResearchUrl,type WebSource} from "../../../lib/core/web-source";
import {sensitiveMemory} from "../../../lib/workspace/memory-lifecycle";
import {APP_VERSION} from "../../../lib/core/app-version";
import {readJsonLimited} from "../../../lib/core/request-guard";
import {NextRequest,NextResponse} from "next/server";
import {createClient} from "../../../utils/supabase/server";
import {reserveRequest} from "../../../lib/core/budget";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(req:NextRequest){
 try{
  const db=await createClient();const {data:{user},error}=await db.auth.getUser();if(error||!user)return NextResponse.json({error:"Giriş gerekli"},{status:401});
  if(!await hasWorkAccess(user.id))return workRequired();
  const account=user.id;
  if(!matchesChatOwner(account,req.headers))return NextResponse.json({error:"Oturum değişti. Sayfayı yenile."},{status:409});
  const parsedBody=await readJsonLimited(req,4096);
    if(!parsedBody.ok)return NextResponse.json({error:parsedBody.error},{status:parsedBody.status});
    const body=parsedBody.value;const q=typeof body?.query==="string"?body.query.trim():"";
  if(q.length<3||q.length>200)return NextResponse.json({error:"3–200 karakterlik araştırma konusu gir."},{status:400});
  if(sensitiveMemory(q)||/\b(?:projem\p{L}*|my project|our project|private repository|gizli proje)\b/iu.test(q))return NextResponse.json({error:"Kişisel bilgileri kaldırarak tekrar dene."},{status:400});
  const web=body.scope==="web";
  const deep=body.depth==="deep";
  const streaming=req.headers.get("accept")==="text/event-stream";
  const intelligence=automaticIntelligence(q,{webAccess:true,multiStepResearch:deep},{attachments:false,comparison:false,live:false});
  const research=web?integratedResearchRequest([{role:"user",content:q}],true):null;
  if(!intelligence.publicShort||!intelligence.webAllowed||web&&!research?.query)
    return NextResponse.json({error:"Yalnızca herkese açık, kişisel bilgi içermeyen bir konu gir."},{status:400});
  const controller=new AbortController();
  const academicOnly = body.scope === "academic";
  const signal = AbortSignal.any([controller.signal, req.signal, AbortSignal.timeout(web?(deep?38000:18000):12000)]);
  if(!await reserveRequest(account,"chat",0))return NextResponse.json({error:"Günlük kota doldu"},{status:429});
  async function collect(event:(stage:string)=>void){
  event("planning");
  let reading=false;
  async function read(response:Response){
    if(!reading){event("reading");reading=true;}
    if(!/application\/(?:[\w.+-]+\+)?json\b/i.test(response.headers.get("content-type")??"")){
      void response.body?.cancel().catch(()=>{});throw Error("Unexpected research format");
    }
    return JSON.parse(await boundedText(response,1_000_000,false,signal));
  }
  event("searching");
  if(web&&research){
    const fresh=research.fresh||wantsCurrentWeb(q)||research.topic!=="general";
    const table=research.standing?await readStanding(research.standing,signal):null;
    if(!table&&research.standing?.source)return NextResponse.json({error:"Seçtiğin kaynaktan puan durumunu doğrulayamadım."},{status:502});
    let passes=1;
    let rows:WebSource[];
    if(table)rows=table.webSources.map(row=>({...row,coverage:"Güncel sezon puan tablosu"}));
    else{
      const result=await gatherEvidence({
        research:{...research,work:true,fresh,manual:false,mode:deep?"DEEP":"STANDARD",locale:body.locale==="en"?"en":"tr"},
        intelligence:{...intelligence,multiStep:deep},userId:account,signal,cacheKey:"",useCache:false,allowNative:true,
        reserve:async()=>{
          if(signal.aborted||!await reserveRequest(account,"chat",0))return false;
          event("expanding");
          return true;
        }
      });
      passes=result.researchPasses;
      rows=result.webSources;
    }
    event("reading");
    if(signal.aborted)return NextResponse.json({error:"Arama zaman sınırına ulaştı. Daha kısa bir sorgu dene."},{status:504});
    event("comparing");
    const sources=rows.filter(row=>safeResearchUrl(row.url)&&!unsafeEvidence(row)).map(row=>({
      title:row.title,url:row.url,text:row.excerpt??"",lang:"web",host:row.publisherHost,
      coverage:row.coverage,publishedAt:row.publishedAt
    }));
    event("checking");
    if(!sources.length)return NextResponse.json({error:research.newsWindow?
      "İstenen tarih aralığında yayın tarihi doğrulanabilen haber bulunamadı.":fresh?
      "Bu sorgu için yeterince güncel bir kaynak bulunamadı. Konuyu veya tarihi netleştirerek tekrar dene.":
      "Sorguyu destekleyen web kaynağı bulunamadı. Daha belirgin bir konu dene."},{status:502});
    event("preparing");
    return NextResponse.json({sources,passes,asOf:dayKey(new Date()),coverage:"Web · "+passes+" arama turu",unavailable:[]},{headers:{"Cache-Control":"private, no-store"}});
  }
  const wikiTasks=(academicOnly ? [] : ["tr","en"]).map(async lang=>{
   const params=new URLSearchParams({action:"query",generator:"search",gsrsearch:q,gsrlimit:deep?"6":"4",prop:"extracts",exintro:"1",explaintext:"1",exchars:"1000",format:"json",formatversion:"2"});
   const response=await fetch("https://"+lang+".wikipedia.org/w/api.php?"+params,{headers:{"User-Agent":`NEXUS/${APP_VERSION} (https://nexus-ifn5.onrender.com)`},signal,cache:"no-store",redirect:"error"});
   if(!response.ok){void response.body?.cancel().catch(()=>{});throw Error("research source failed");}const data=await read(response);
   return (Array.isArray(data?.query?.pages)?data.query.pages:[]).filter((r:any)=>Number.isSafeInteger(r.pageid)&&typeof r.title==="string"&&typeof r.extract==="string"&&r.extract.trim()).map((r:any)=>({title:researchTitle(r.title),text:boundedEvidencePrefix(r.extract,1000),url:"https://"+lang+".wikipedia.org/?curid="+r.pageid,lang}));
  });
  const crossrefTask=async()=>{
    const params=new URLSearchParams({"query.bibliographic":q,rows:deep?"10":"5",select:"DOI,title,container-title,published,author"});
    const r=await fetch("https://api.crossref.org/works?"+params,{headers:{"User-Agent":`NEXUS/${APP_VERSION} (https://nexus-ifn5.onrender.com)`},cache:"no-store",signal,redirect:"error"});
    if(!r.ok){void r.body?.cancel().catch(()=>{});throw Error("Crossref unavailable");}
    const data=await read(r);const items=Array.isArray(data?.message?.items)?data.message.items:[];
    return items.filter((x:any)=>typeof x?.DOI==="string"&&/^10\.\d{4,9}\/[^\s]{1,220}$/.test(x.DOI)&&typeof x?.title?.[0]==="string").map((x:any)=>({
     title:researchTitle(x.title[0]),
     text:"Bibliyografik kayıt; tam metin okunmadı. Yayın: "+String(x["container-title"]?.[0]||"belirtilmemiş").slice(0,160)+". Yıl: "+String(x.published?.["date-parts"]?.[0]?.[0]||"bilinmiyor")+". Yazarlar: "+(Array.isArray(x.author)?x.author.slice(0,4).map((a:any)=>String(a.family||"").slice(0,80)).join(", "):"belirtilmemiş"),
     url:"https://doi.org/"+encodeURIComponent(x.DOI),lang:"akademik"
    }));
  };
  const results=await Promise.allSettled([...wikiTasks,crossrefTask()]);
  event("comparing");
  const candidates=Array.from(new Map<string,{title:string;text:string;url:string;lang:string}>(results.flatMap(r=>r.status==="fulfilled"?r.value:[]).map((s:any)=>[s.url,s])).values());
  event("checking");
  const sources=candidates.filter(s=>safeResearchUrl(s.url)&&s.title.trim()&&!unsafeEvidence({...s,excerpt:s.text})).slice(0,deep?22:13);
  event("preparing");
  const unavailable=(academicOnly ? ["Crossref"] : ["Türkçe Vikipedi","İngilizce Vikipedi","Crossref"]).filter((_,i)=>results[i].status==="rejected");
  if(!sources.length)return NextResponse.json({error:"Kaynak bulunamadı veya kaynak servisi yanıt vermedi."},{status:502});
  return NextResponse.json({sources,unavailable,coverage:academicOnly?"Crossref yayın kayıtları; yayınların tam metni okunmadı.":"Vikipedi özetleri ve Crossref yayın kayıtları; yayınların tam metni okunmadı, bağımsız doğrulama yapılmadı."},{headers:{"Cache-Control":"no-store"}});
  }
  if(!streaming)return await collect(()=>{});
  const started=performance.now();
  return new Response(new ReadableStream({
    async start(stream){
      const send=(data:unknown)=>{if(!controller.signal.aborted)stream.enqueue(new TextEncoder().encode("data: "+JSON.stringify(data)+"\n\n"));};
      try{
        const result=await collect(stage=>send({stage}));
        send({result:await result.json(),durationMs:Math.round(performance.now()-started)});
      }catch{send({error:true});}
      finally{if(!controller.signal.aborted)stream.close();}
    },
    cancel(){controller.abort();}
  }),{headers:{"Content-Type":"text/event-stream; charset=utf-8","Cache-Control":"private, no-store, no-transform"}});
 }catch{return NextResponse.json({error:"Araştırma servisine ulaşılamadı."},{status:503})}
}
