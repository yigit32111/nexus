import {useInterfaceLanguage} from "./InterfaceLanguage";
import { ArrowUpRight, BookOpen, Code2, Sparkles, Globe, FileText, ShieldCheck, MessageCircle, Languages, ImageIcon, Calculator, CalendarDays, Presentation, ClipboardList, Layers } from "lucide-react";
import { areaStarters, type WorkspaceArea } from "../lib/workspace/student-workspace";
type Props = {
  onSelectStarterPrompt: (prompt: string) => void;
  onTriggerFileUpload: () => void;
  area?: WorkspaceArea;
  imageEnabled?: boolean;
};
const icons: Record<string,typeof BookOpen>={conversation:MessageCircle,ideas:Sparkles,"language-chat":Languages,pdf:FileText,quiz:ClipboardList,flashcards:Layers,math:Calculator,plan:CalendarDays,presentation:Presentation,image:ImageIcon,study:BookOpen,research:Globe,developer:Code2,innovation:Sparkles};

export function StarterPrompts({onSelectStarterPrompt,onTriggerFileUpload,area="chat",imageEnabled=false}: Props) {
 const {t,language}=useInterfaceLanguage();
 if(area==="work")return <>
   <div className="prompt-grid">{([
    [Layers,language==="en"?"Two models":"İki modele sor",language==="en"?"Ask two different models to evaluate this idea: ":"Bu fikri iki farklı yapay zekâ değerlendirsin: "],
    [Globe,language==="en"?"Research":"Araştır",language==="en"?"Research this topic with sources: ":"Bu konuyu kaynaklarla araştır: "],
    [Presentation,language==="en"?"Presentation":"Sunum",language==="en"?"Prepare a presentation about ":"Sunum hazırla. Konu "],
   ] as const).map(([Icon,title,prompt])=><button key={title} type="button" onClick={()=>onSelectStarterPrompt(prompt)}>
    <Icon size={17}/><span><b>{title}</b></span><ArrowUpRight aria-hidden="true" className="starter-direction"/>
   </button>)}</div>
   <p className="welcome-foot">{language==="en"?"Describe your task. NEXUS will suggest tools.":"Ne yapmak istediğini yaz. NEXUS uygun araçları seçer."}</p>
 </>;
 const items=areaStarters(area,language,imageEnabled);
 return <>
  <div className="prompt-grid">
   {items.map(({id,title,description,prompt,action})=>{const Icon=icons[id]??Sparkles;return <button key={id} type="button" onClick={()=>{onSelectStarterPrompt(prompt);if(action==="file")onTriggerFileUpload();}}><Icon size={17}/><span><b>{title}</b><small>{description}</small></span><ArrowUpRight aria-hidden="true" className="starter-direction" size={16}/></button>;})}
  </div>
  <div className="welcome-foot"><ShieldCheck size={14}/>{t("Sohbetlerin ve hafızan hesabına özel saklanır.")}</div>
 </>;
}
