import {ownerImageQuotaDisabled,imageProviderConfig} from "../../../lib/providers/image-provider";
import Link from "next/link";
import {notFound} from "next/navigation";
import {getCoreAdmin,isCoreOwnerId} from "../../../lib/core/permissions";
import {NexusLogo} from "../../../components/NexusBrand";
import {ImageStudio} from "../../../components/ImageStudio";
export const dynamic="force-dynamic";
export const metadata={title:"NEXUS Image Studio",robots:{index:false,follow:false}};
export default async function ImageStudioPage(){
 const user=await getCoreAdmin().catch(()=>null);
 if(!user||!isCoreOwnerId(user.id))notFound();
 const config=imageProviderConfig();
 const provider=config?.name==="openrouter"?"OpenRouter":"OpenAI";
 const enabled=Boolean(config);
 return <main className="n51-admin"><aside className="n51-nav"><Link className="n51-brand" href="/"><NexusLogo size={42}/><div><strong>NEXUS</strong><small>IMAGE STUDIO</small></div></Link><Link className="n51-back" href="/">← Sohbete dön</Link></aside><div className="n51-main"><header className="n51-header"><span className="n51-kicker">NEXUS · {provider}</span><h1>Görsel Stüdyosu</h1></header><ImageStudio enabled={enabled} provider={provider} quotaDisabled={ownerImageQuotaDisabled(config)}/></div></main>;
}
