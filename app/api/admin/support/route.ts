import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {createAdminClient} from "../../../../utils/supabase/admin";
import {readJsonLimited} from "../../../../lib/core/request-guard";
import {parseSupportUpdate} from "../../../../lib/core/support-policy";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function owner(){const user=await getCoreAdmin().catch(()=>null);return user&&isCoreOwnerId(user.id)?user:null;}
export async function GET(req:Request){
 if(!await owner())return reply({error:"Yetkisiz."},401);
 const filter=new URL(req.url).searchParams.get("filter");
 if(filter!==null&&filter!=="resolved")return reply({error:"Geçersiz filtre."},400);
 try{
  const query=createAdminClient().from("nexus_support_tickets").select("id,category,subject,body,status,response,created_at,updated_at",{count:"exact"});
  const {data,error,count}=await (filter==="resolved"?query.eq("status","resolved"):query.in("status",["open","in_progress"])).order("created_at",{ascending:filter!=="resolved"}).limit(50);
  if(error)throw Error("read");
  return reply({tickets:data??[],total:count});
 }catch{return reply({error:"Destek kayıtları alınamadı."},503);}
}
export async function POST(req:Request){
 if(!await owner())return reply({error:"Yetkisiz."},401);
 if(req.headers.get("origin")!==new URL(process.env.NEXT_PUBLIC_APP_URL||req.url).origin)return reply({error:"Geçersiz istek."},403);
 const raw=await readJsonLimited(req,16384,5000);if(!raw.ok)return reply({error:raw.error},raw.status);
 const value=parseSupportUpdate(raw.value);if(!value)return reply({error:"Geçersiz durum veya yanıt."},400);
 try{
  const {data,error}=await createAdminClient().rpc("nexus_support_update",{p_id:value.id,p_status:value.status,p_response:value.response});
  if(error)throw Error("write");
  return data===true?reply({ok:true}):reply({error:"Talep zaten güncellenmiş veya bulunamadı. Listeyi yenile."},409);
 }catch{return reply({error:"Destek talebi güncellenemedi."},503);}
}
