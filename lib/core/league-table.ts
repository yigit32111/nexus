import {boundedText} from "./chat-web-research.ts";

const clubs = ["Galatasaray","Beşiktaş","Trabzonspor","Amed SK","Kocaelispor","Fenerbahçe",
  "Kasımpaşa","Başakşehir","Rizespor","Göztepe","Gençlerbirliği","Konyaspor","Çorum FK",
  "Erzurumspor","Alanyaspor","Samsunspor","Gaziantep FK","Eyüpspor"];
const fold=(s:string)=>s.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"").replace(/[’']/g,"").trim();
const urls={
  tff:"https://www.tff.org/default.aspx?pageID=198",
  mackolik:"https://www.mackolik.com/puan-durumu/t%C3%BCrkiye-trendyol-s%C3%BCper-lig/482ofyysbdbeoxauk19yg7tdt",
};
type Turn={role:string;content:unknown};
export type Standing={club:string;season:string;source:keyof typeof urls|null;brief:boolean};

function intent(turn:Turn|undefined){
  if(turn?.role!=="user"||typeof turn.content!=="string"||turn.content.length>200)return null;
  const q=fold(turn.content);
  if(!/\bkacinci(?:dir)?\b/.test(q))return null;
  const words=" "+q.replace(/[^a-z0-9]+/g," ")+" ";
  const teams=clubs.filter(c=>["","nin","in","un"].some(suffix=>words.includes(" "+fold(c)+suffix+" ")));
  const season=q.match(/\b(20\d\d)[/-](20\d\d)\b/)?.[0]??"";
  // Only a simple rank request. Never forward free text or earlier turns to a publisher.
  const rest=q.replace(season,"").replace(teams.length?fold(teams[0]):"","")
    .replace(/\b(?:nin|in|un|su an|simdi|guncel|olarak|bu|sezon(?:u|unda)?|super lig(?:de|inde)?|ligde|puan durumunda|kacinci(?:dir)?|sirada(?:dir)?|oldugunu|bana|bir|bilgiyi|bul|ve|sadece|yalnizca|soyle|lutfen|mack?olik(?:ten|te|e gore)?|tff(?:den|de|ye gore)?)\b/g,"")
    .replace(/[\s?.,!]/g,"");
  if(rest||teams.length>1)return null;
  const source:keyof typeof urls|null=/mack?olik/.test(q)?"mackolik":/tff/.test(q)?"tff":null;
  return {club:teams[0],source,season:season.replace("-","/"),brief:/sadece|yalnizca/.test(q)};
}
export function standingIntent(turns:readonly Turn[]):Standing|null{
  const now=intent(turns.at(-1));
  if(!now)return null;
  if(now.club)return now;
  if(!now.source)return null;
  const prev=intent(turns.slice(0,-1).findLast(t=>t.role==="user"));
  return prev?.club?{...now,club:prev.club,season:now.season||prev.season}:null;
}

export function parseStanding(html:string,request:Standing,key:keyof typeof urls,date=new Date()){
  const mac=key==="mackolik";
  const heading=mac?html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]:html.match(/Trendyol Süper Lig [\d-]+ Sezonu Puan Cetveli/)?.[0];
  const season=heading?.match(/Süper Lig (20\d\d)[/-](20\d\d)/);
  if(!season||Number(season[1])+1!==Number(season[2]))return null;
  const year=date.getUTCFullYear()-(date.getUTCMonth()<6?1:0);
  if(+season[1]!==year||request.season&&request.season!==season[1]+"/"+season[2])return null;
  const table=mac?html:html.slice(html.indexOf(heading!));
  const tffAliases:Record<string,string>={"Amed SK":"Amed Sportif Faaliyetler","Gaziantep FK":"Gaziantep Futbol Kulübü"};
  const target=fold(mac?request.club:tffAliases[request.club]??request.club);
  for(const m of table.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)){
    const row=m[0];
    const plain=row.replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
    const fields=plain.match(/^(\d{1,2})\.\s*(.+?)\s+(\d{1,2})(?:\s+-?\d+){7}$/);
    const team=mac?row.match(/data-team-name="([^"]+)"/)?.[1]:fields?.[2];
    if(!team||!fold(team).includes(target))continue;
    const rank=Number(mac?row.match(/class="[^"]*__rank"[^>]*>\s*(\d+)/)?.[1]:fields?.[1]);
    const played=Number(mac?row.match(/__team"[\s\S]*?<\/td>\s*<td[^>]*>\s*(\d+)/)?.[1]:fields?.[3]);
    if(!(rank>=1&&rank<=20&&played>0&&played<=38))continue;
    const excerpt=request.club+" "+season[1]+"/"+season[2]+" Süper Lig, "+played+" maç, "+rank+". sırada.";
    return {reply:request.brief?rank+". sırada.":request.club+" Süper Lig’de "+rank+". sırada.",
      webSources:[{title:(mac?"Maçkolik":"TFF")+" · Süper Lig puan durumu",url:urls[key],excerpt,publisherHost:new URL(urls[key]).hostname}]};
  }
  return null;
}

export async function readStanding(request:Standing,signal:AbortSignal,fetcher=fetch){
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(9000)]);
  const sources: Array<keyof typeof urls>=request.source?[request.source]:["tff","mackolik"];
  for(const key of sources){
    if(deadline.aborted)break;
    try{
      const timeout=AbortSignal.any([deadline,AbortSignal.timeout(key==="tff"?4000:8000)]);
      const response=await fetcher(urls[key],{signal:timeout,redirect:"error",cache:"no-store"});
      const text=await boundedText(response,5_000_000,false,timeout,key==="tff"?"windows-1254":"utf-8");
      const result=parseStanding(text,request,key);
      if(result&&!deadline.aborted)return result;
    }catch{ /* try the other official table only when the user did not specify a publisher */ }
  }
  return null;
}

export function standingResponse(result:NonNullable<Awaited<ReturnType<typeof readStanding>>>,stream:boolean){
  const headers={"Cache-Control":"no-store"};
  if(!stream)return Response.json(result,{headers});
  const frames=[{type:"web_sources",sources:result.webSources},{type:"content",text:result.reply}];
  return new Response(frames.map(frame=>"data: "+JSON.stringify(frame)+"\n\n").join("")+"data: [DONE]\n\n",
    {headers:{...headers,"Content-Type":"text/event-stream; charset=utf-8"}});
}
