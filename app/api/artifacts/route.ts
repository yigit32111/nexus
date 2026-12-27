import {hasWorkAccess,workRequired} from "../../../lib/billing/work-access";
import {artifactLimitError} from "../../../lib/workspace/cards";
import {readJsonLimited} from "../../../lib/core/request-guard";
import {NextRequest,NextResponse} from "next/server";
import {createClient} from "../../../utils/supabase/server";
import {reserveRequest} from "../../../lib/core/budget";
import {createPdf} from "../../../lib/workspace/pdf.cjs";
import {createDocx} from "../../../lib/workspace/docx.cjs";
import {createXlsx} from "../../../lib/workspace/xlsx";
import {parsePresentation} from "../../../lib/workspace/presentation-plan";
import {analyzeSheet} from "../../../lib/workspace/spreadsheet-analysis";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(req:NextRequest){
 try{
  const db=await createClient();const {data:{user},error}=await db.auth.getUser();if(error||!user)return NextResponse.json({error:"Giriş gerekli"},{status:401});
  if(!await hasWorkAccess(user.id))return workRequired();
  const parsedBody=await readJsonLimited(req,196608);
    if(!parsedBody.ok)return NextResponse.json({error:parsedBody.error},{status:parsedBody.status});
    const body=parsedBody.value;const text: string=typeof body?.text==="string"?body.text:""; const format: string=typeof body?.format==="string"?body.format:"";
  if(!text.trim()||text.length>24000||!["pdf","docx","xlsx","pptx","zip","csv","md","txt"].includes(format))return NextResponse.json({error:"Geçersiz içerik veya biçim."},{status:400});
  const limitError=artifactLimitError(text,format);
  if(limitError)return NextResponse.json({error:limitError},{status:400});
  const slides=format==="pptx"&&body.structured===true?parsePresentation(text):null;
  if(format==="pptx"&&body.structured===true&&!slides)return NextResponse.json({error:"Her slayt için ## başlık ve 1–5 kısa madde (-) kullan."},{status:400});
  const typedSheet=format==="xlsx"&&body.typedSheet===true;
  if(typedSheet&&!analyzeSheet(text))return NextResponse.json({error:"Geçersiz tablo içeriği."},{status:400});
  if(!await reserveRequest(user.id,"chat",0))return NextResponse.json({error:"Günlük kota doldu."},{status:429});
  let bytes:Uint8Array;let mime="application/octet-stream";
  const lines=text.split("\n");
  const title=typeof body.title==="string"?body.title.slice(0,100):"NEXUS Belgesi";
  const structured=body.structured===true;
  if(format==="pdf"){bytes=new Uint8Array(await createPdf(text,title,structured));mime="application/pdf";}
  else if(format==="docx"){bytes=new Uint8Array(await createDocx(text,title,structured));mime="application/vnd.openxmlformats-officedocument.wordprocessingml.document";}
  else if(format==="xlsx"){bytes=await createXlsx(text,typedSheet);mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";}
  else if(format==="pptx"){const PptxGenJS=(await import("pptxgenjs")).default;const ppt=new PptxGenJS();ppt.layout="LAYOUT_WIDE";if(slides){for(const [i,content] of slides.entries()){const slide=ppt.addSlide();slide.background={color:"151515"};slide.addText("NEXUS  |  "+(i+1)+" / "+slides.length,{x:0.55,y:0.35,w:12.2,h:0.35,fontSize:12,color:"E5BE55",bold:true,margin:0});slide.addText(content.title,{x:0.55,y:0.95,w:12.2,h:1.05,fontSize:28,color:"FFFFFF",bold:true,margin:0,fit:"shrink"});for(const [j,bullet] of content.bullets.entries()){slide.addText("•  "+bullet,{x:0.65,y:2.15+j*0.9,w:12,h:0.83,fontSize:19,color:"E5E5E5",margin:0,fit:"shrink"});}}}else for(let i=0;i<Math.min(text.length,18000);i+=650){const slide=ppt.addSlide();slide.background={color:"101827"};slide.addText("NEXUS • "+(Math.floor(i/650)+1),{x:0.5,y:0.35,w:12,h:0.5,fontSize:22,color:"A5B4FC"});slide.addText(text.slice(i,i+650),{x:0.55,y:1.1,w:12.1,h:5.9,fontSize:18,color:"FFFFFF",margin:0.1,breakLine:false});}bytes=new Uint8Array(await ppt.write({outputType:"nodebuffer"}) as Buffer);mime="application/vnd.openxmlformats-officedocument.presentationml.presentation";}
  else if(format==="zip"){const JSZip=(await import("jszip")).default;const z=new JSZip();z.file("nexus-notes.txt",text);bytes=new Uint8Array(await z.generateAsync({type:"uint8array"}));mime="application/zip";}
  else if(format==="csv"){const escaped=lines.map(l=>l.split("\t").map(v=>'"'+(/^[\s]*[=+\-@]/.test(v)?"'"+v:v).replace(/"/g,'""')+'"').join(",")).join("\r\n");bytes=new TextEncoder().encode("\uFEFF"+escaped);mime="text/csv;charset=utf-8";}
  else{bytes=new TextEncoder().encode(text);mime=format==="txt"?"text/plain;charset=utf-8":"text/markdown;charset=utf-8";}
  return new Response(new Uint8Array(bytes),{headers:{"Content-Type":mime,"Content-Disposition":'attachment; filename="nexus-output.'+format+'"',"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
 }catch(e){console.error("NEXUS ARTIFACT ERROR");return NextResponse.json({error:"Dosya oluşturulamadı."},{status:500})}
}
