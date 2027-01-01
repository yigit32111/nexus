import Link from "next/link";
import {notFound} from "next/navigation";
import {getCoreAdmin} from "../../../lib/core/permissions";
import {SupportCenter} from "../../../components/SupportCenter";
import {createAdminClient} from "../../../utils/supabase/admin";
import type {SupportTicket} from "../../../lib/core/support-policy";
import {NexusLogo} from "../../../components/NexusBrand";
export const dynamic="force-dynamic";
export const metadata={title:"Destek Yönetimi | NEXUS AI",robots:{index:false,follow:false}};
export default async function AdminSupportPage(){
 const admin=await getCoreAdmin();
 if(!admin)notFound();
 let tickets:SupportTicket[]|null=null,total:number|null=null,error="";
 try{
  const result=await createAdminClient().from("nexus_support_tickets").select("id,category,subject,body,status,response,created_at,updated_at",{count:"exact"}).in("status",["open","in_progress"]).order("created_at",{ascending:true}).limit(50);
  if(result.error)throw Error("support_read");
  tickets=result.data as SupportTicket[];total=result.count;
 }catch{error="Destek kayıtları alınamadı. Listeyi yenilemeyi dene.";}
 return <main className="n51-admin">
  <aside className="n51-nav">
   <Link className="n51-brand" href="/admin"><NexusLogo size={42}/><div><strong>NEXUS</strong><small>Yönetim · Destek</small></div></Link>
   <nav aria-label="Destek yönetimi"><Link href="/admin">Genel bakış</Link><Link href="/admin/support" aria-current="page">Destek talepleri</Link><Link href="/help">Yardım merkezi</Link></nav>
   <Link className="n51-back" href="/admin">← Yönetim paneli</Link>
  </aside>
  <div className="n51-main">
   <header className="n51-header"><span className="n51-kicker">NEXUS · HELP CENTER 2.0</span><h1>Destek Yönetimi</h1><p>Kullanıcı taleplerini incele, durumunu güncelle ve insan tarafından yazılan yanıtları gönder.</p></header>
   <SupportCenter admin initialTickets={tickets} initialTotal={total} initialError={error}/>
  </div>
 </main>;
}
