import type {Metadata} from "next";
import {HelpContent} from "./HelpContent";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"NEXUS AI — Yardım merkezi",description:"NEXUS hesabı, modeller, kullanım hakları ve üyelik hakkında yardım."};
export default function HelpPage(){return <HelpContent/>;}
