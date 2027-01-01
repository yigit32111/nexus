import "server-only";
import Link from "next/link";
import {notFound} from "next/navigation";
import {getCoreAdmin,isCoreOwnerId} from "../../../lib/core/permissions";
import {NexusLogo} from "../../../components/NexusBrand";
import {FloorplanExplorer} from "../../../components/FloorplanExplorer";
import type {FloorplanData} from "../../../lib/floorplan/types";
import graph from "../../../lib/floorplan/generated/map.json";
import styles from "./floorplan.module.css";
export const dynamic="force-dynamic";
export const metadata={title:"Sistem Haritası | NEXUS AI",robots:{index:false,follow:false}};
export default async function FloorplanPage(){
 const admin=await getCoreAdmin();
 if(!admin||!isCoreOwnerId(admin.id))notFound();
 return <main className="n51-admin">
  <aside className="n51-nav">
   <Link className="n51-brand" href="/admin"><NexusLogo size={42}/><div><strong>NEXUS</strong><small>Yönetim · Sistem</small></div></Link>
   <nav aria-label="Sistem haritası"><Link href="/admin">Genel bakış</Link><Link href="/admin/floorplan" aria-current="page">Sistem haritası</Link><Link href="/admin/support">Destek talepleri</Link></nav>
   <Link className="n51-back" href="/admin">← Yönetim paneli</Link>
  </aside>
  <div className={`n51-main ${styles.shell}`}>
   <header className="n51-header"><span className="n51-kicker">NEXUS · FLOORPLAN 1.0</span><h1>Sistem Haritası</h1><p>Yayınlanan kaynak kodunun bağlantı haritası · Salt okunur · Yalnızca sistem sahibi</p></header>
   <FloorplanExplorer data={graph as FloorplanData}/>
  </div>
 </main>;
}
