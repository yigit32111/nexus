import {useInterfaceLanguage} from "./InterfaceLanguage";
import { educationStarterCopy } from "../lib/workspace/education-starters";
import { BookOpen, Code2, Sparkles, Globe, FileText, ShieldCheck } from "lucide-react";

type Props = {
  onSelectStarterPrompt: (prompt: string) => void;
  onTriggerFileUpload: () => void;
};

export function StarterPrompts({ onSelectStarterPrompt, onTriggerFileUpload }: Props) {
 const {t,language}=useInterfaceLanguage();
 const modes=educationStarterCopy(language);
 const icons={study:BookOpen,research:Globe,developer:Code2,innovation:Sparkles};
  return (
    <>
      <div className="prompt-grid">
        {modes.map(({id,title,description,prompt})=>{const Icon=icons[id];return <button key={id} type="button" onClick={()=>onSelectStarterPrompt(prompt)}><Icon size={17}/><span><b>{title}</b><small>{description}</small></span></button>;})}
        <button
          type="button"
          onClick={() =>
            onSelectStarterPrompt("Bugün çalışmam gereken konular için adım adım bir plan hazırla.")
          }
        >
          <BookOpen size={17} />
          <span>
            <b>{t("Çalışma planı")}</b>
            <small>{t("Konuları planla ve takip et")}</small>
          </span>
        </button>
        <button
          type="button"
          onClick={() =>
            onSelectStarterPrompt(
              t("Bana interaktif bir Pomodoro zamanlayıcı React bileşeni yaz.")
            )
          }
        >
          <Code2 size={17} />
          <span>
            <b>{t("Canlı React uygulaması")}</b>
            <small>{t("Canvas 2.0 ile anında çalıştır")}</small>
          </span>
        </button>
        <button
          type="button"
          onClick={() =>
            onSelectStarterPrompt("Bir fikri geliştirmek istiyorum. Bana birkaç yaratıcı başlangıç öner.")
          }
        >
          <Sparkles size={17} />
          <span>
            <b>{t("Fikir geliştir")}</b>
            <small>{t("Yaratıcı seçenekleri keşfet")}</small>
          </span>
        </button>
        <button type="button" onClick={onTriggerFileUpload}>
          <FileText size={17} />
          <span>
            <b>{t("Dosya incele")}</b>
            <small>{t("PDF, metin veya görsel analiz et")}</small>
          </span>
        </button>
      </div>
      <div className="welcome-foot">
        <ShieldCheck size={14} /> {t("Sohbetlerin ve hafızan hesabına özel saklanır.")}
      </div>
    </>
  );
}
