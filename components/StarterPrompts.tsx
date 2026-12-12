import { BookOpen, Code2, Sparkles, FileText, ShieldCheck } from "lucide-react";

type Props = {
  onSelectStarterPrompt: (prompt: string) => void;
  onTriggerFileUpload: () => void;
};

export function StarterPrompts({ onSelectStarterPrompt, onTriggerFileUpload }: Props) {
  return (
    <>
      <div className="prompt-grid">
        <button
          type="button"
          onClick={() =>
            onSelectStarterPrompt("Bugün çalışmam gereken konular için adım adım bir plan hazırla.")
          }
        >
          <BookOpen size={17} />
          <span>
            <b>Çalışma planı</b>
            <small>Konuları planla ve takip et</small>
          </span>
        </button>
        <button
          type="button"
          onClick={() =>
            onSelectStarterPrompt(
              "Bana interaktif bir Pomodoro zamanlayıcı React bileşeni yaz."
            )
          }
        >
          <Code2 size={17} />
          <span>
            <b>Canlı React uygulaması</b>
            <small>Canvas 2.0 ile anında çalıştır</small>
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
            <b>Fikir geliştir</b>
            <small>Yaratıcı seçenekleri keşfet</small>
          </span>
        </button>
        <button type="button" onClick={onTriggerFileUpload}>
          <FileText size={17} />
          <span>
            <b>Dosya incele</b>
            <small>PDF, metin veya görsel analiz et</small>
          </span>
        </button>
      </div>
      <div className="welcome-foot">
        <ShieldCheck size={14} /> Sohbetlerin ve hafızan hesabına özel saklanır.
      </div>
    </>
  );
}
