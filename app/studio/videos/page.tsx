import Link from "next/link";
import {notFound} from "next/navigation";
import {getCoreAdmin} from "../../../lib/core/permissions";
import {NexusLogo} from "../../../components/NexusBrand";
import {VideoWorkspace} from "../../../components/VideoWorkspace";
import "./video.css";
export const dynamic="force-dynamic";
export const metadata={title:"NEXUS Video Studio",robots:{index:false,follow:false}};
export default async function VideoStudioPage(){
 const user=await getCoreAdmin().catch(()=>null);
 if(!user)notFound();
 return <main className="n51-admin"><aside className="n51-nav"><Link className="n51-brand" href="/"><NexusLogo size={42}/><div><strong>NEXUS</strong><small>VIDEO STUDIO</small></div></Link><Link className="n51-back" href="/">← Sohbete dön</Link></aside><div className="n51-main"><header className="n51-header"><span className="n51-kicker">NEXUS · VIDEO STUDIO</span><h1>Video Stüdyosu</h1></header><VideoWorkspace accountId={user.id} statusEnabled={process.env.NEXUS_VIDEO_STATUS_ENABLED==="true"}/></div></main>;
}
