import {createClient} from "../../../utils/supabase/server";
import {createAdminClient} from "../../../utils/supabase/admin";
import {readJsonLimited} from "../../../lib/core/request-guard";
import {parseSupportCreate} from "../../../lib/core/support-policy";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function viewer(){try{const {data:{user},error}=await (await createClient()).auth.getUser();return error?null:user;}catch{return null;}}
export async function GET(){
 const user=await viewer();if(!user)return reply({error:"Giriş yapmalısın."},401);
 try{
  const {data,error}=await createAdminClient().from("nexus_support_tickets").select("id,category,subject,body,status,response,created_at,updated_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(50);
  if(error)throw Error("read");
  return reply({tickets:data??[]});
 }catch{return reply({error:"Destek sistemi şu anda kullanılamıyor."},503);}
}
export async function POST(req:Request){
 const user=await viewer();if(!user)return reply({error:"Giriş yapmalısın."},401);
 if(req.headers.get("origin")!==new URL(process.env.NEXT_PUBLIC_APP_URL||req.url).origin)return reply({error:"Geçersiz istek."},403);
 const raw=await readJsonLimited(req,16384,5000);if(!raw.ok)return reply({error:raw.error},raw.status);
 const value=parseSupportCreate(raw.value);if(!value)return reply({error:"Talep alanlarını kontrol et."},400);
 try{
  const {data,error}=await createAdminClient().rpc("nexus_support_create",{p_user:user.id,p_request:value.requestId,p_category:value.category,p_subject:value.subject,p_body:value.body});
  if(error)throw Error("write");
  return data?reply({id:data},201):reply({error:"Destek talebi sınırına ulaştın. 24 saatte en fazla 3 yeni, aynı anda en fazla 5 açık talep oluşturabilirsin."},429);
 }catch{return reply({error:"Destek talebi doğrulanamadı. Aynı talebi tekrar deneyebilirsin."},503);}
}
