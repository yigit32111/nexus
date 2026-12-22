import {APP_VERSION} from "../lib/core/app-version";
import Image from "next/image";

export function NexusLogo({size=64,className="",decorative=false}:{size?:number;className?:string;decorative?:boolean}) {
  return <Image src="/icon.svg" alt={decorative?"":"NEXUS logosu"} width={size} height={size} unoptimized className={`nexus-logo ${className}`} />;
}

export function NexusWordmark({hero=false,size=36}:{hero?:boolean;size?:number}) {
  return <span className={hero?"nexus-hero-mark":"nexus-wordmark"}><NexusLogo size={size} decorative/><span>NEXUS</span></span>;
}

export function NexusSplash() {
  return (
    <main className="loading-screen nexus-splash">
      <div className="loading-mark" role="status" aria-live="polite">
        <div className="nexus-splash-logo"><NexusLogo size={104}/></div>
        <div className="nexus-splash-word">NEXUS <span>AI</span></div>
        <h1>Hoş geldin.</h1>
        <p>Çalışma alanın hazırlanıyor…</p>
        <div className="nexus-progress" aria-hidden="true"><span/></div>
        <small className="nexus-splash-version">{APP_VERSION}</small>
      </div>
    </main>
  );
}
