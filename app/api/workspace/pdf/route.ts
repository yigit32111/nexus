import {hasWorkAccess,workRequired} from "../../../../lib/billing/work-access";
import {NextRequest,NextResponse} from "next/server";
import {createClient} from "../../../../utils/supabase/server";
import {readJsonLimited} from "../../../../lib/core/request-guard";
import {FixedWindowRateGate} from "../../../../lib/core/fixed-window-rate-gate";
import {extractPdfPages} from "../../../../lib/core/pdf-text";
import {WorkCapacityError,WorkGate} from "../../../../lib/core/work-gate";
import {boundNotebookDocument,NOTEBOOK_PDF_BYTES,NOTEBOOK_PAGE_LIMIT} from "../../../../lib/workspace/pdf-notebook";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const rateGate=new FixedWindowRateGate(6,60000);
const uploadGate=new WorkGate(2);
const maxEncoded=4*Math.ceil(NOTEBOOK_PDF_BYTES/3);
const reply=(data:object,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(req:NextRequest){
 try{
  const db=await createClient();
  const {data:{user},error}=await db.auth.getUser();
  if(error||!user||user.is_anonymous)return reply({error:"Giriş gerekli."},401);
  if(!await hasWorkAccess(user.id))return workRequired();
  if(!rateGate.allow(user.id))return reply({error:"PDF istek sınırı doldu. Bir dakika sonra dene."},429);
  return await uploadGate.run(async()=>{
   const parsed=await readJsonLimited(req,maxEncoded+128);
   if(!parsed.ok)return reply({error:parsed.error},parsed.status);
   const encoded=parsed.value?.base64;
   if(typeof encoded!=="string"||!encoded.length||encoded.length>maxEncoded||encoded.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return reply({error:"Geçersiz PDF verisi."},400);
   const bytes=Buffer.from(encoded,"base64");
   if(bytes.length>NOTEBOOK_PDF_BYTES)return reply({error:"PDF en fazla 8 MB olabilir."},413);
   if(bytes.length<8||bytes.subarray(0,5).toString("ascii")!=="%PDF-"||bytes.toString("base64")!==encoded)return reply({error:"Geçersiz PDF dosyası."},400);
   if(req.signal.aborted)return reply({error:"İstek iptal edildi."},400);
   const doc=boundNotebookDocument(await extractPdfPages(bytes,NOTEBOOK_PAGE_LIMIT));
   return reply(doc);
  });
 }catch(error){return error instanceof WorkCapacityError?reply({error:"PDF işleme kapasitesi dolu. Daha sonra dene."},429):reply({error:"PDF okunamadı. Şifreli veya bozuk dosya olabilir."},422);}
}
