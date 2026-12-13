import type {Metadata} from "next";
import {WelcomeContent} from "./WelcomeContent";
// Next.js must render this page per request to attach the proxy-generated nonce.
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"NEXUS AI — Tek Platform. Sonsuz Olasılık.",description:"Türkçe yapay zekâ sohbeti, kaynaklı araştırma ve kişisel çalışma alanı.",alternates:{canonical:"https://nexus-ifn5.onrender.com/welcome"},openGraph:{title:"NEXUS AI — Tek Platform. Sonsuz Olasılık.",description:"Türkçe yapay zekâ sohbeti, kaynaklı araştırma ve kişisel çalışma alanı.",url:"https://nexus-ifn5.onrender.com/welcome",siteName:"NEXUS AI",locale:"tr_TR",type:"website"}};
export default function Welcome(){return <WelcomeContent/>;}
