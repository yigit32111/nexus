"use client";
import {useRef, useState} from "react";
import {Download, Upload} from "lucide-react";
import type {Prefs} from "../types/nexus";
import {useInterfaceLanguage} from "./InterfaceLanguage";

export type ImportBackup = (
  file: File,
  restoreAppearance?: (settings: Pick<Partial<Prefs>, "theme" | "appearance">) => void,
) => Promise<void>;

type Props = {
  onExport: () => void;
  onImport: ImportBackup;
  onUpdatePrefs: (update: (current: Prefs) => Prefs) => void;
};

export function BackupActions({onExport, onImport, onUpdatePrefs}: Props) {
  const {t} = useInterfaceLanguage();
  const input = useRef<HTMLInputElement>(null);
  const [appearance, setAppearance] = useState(false);
  const [reading, setReading] = useState(false);

  async function readFile(file: File) {
    setReading(true);
    try {
      await onImport(file, appearance ? patch => onUpdatePrefs(current => ({...current, ...patch})) : undefined);
    } finally {
      setReading(false);
      setAppearance(false);
    }
  }

  return <>
    <button type="button" onClick={onExport}>
      <Download size={15}/> {t("Sohbetleri ve görünümü yedekle (.json)")}
    </button>
    <small className="backup-info">{t("Ek dosyalar yedeğe dahil edilmez. İçe aktarılan yeni sohbetler buluta kaydedilir.")}</small>
    <label className="backup-appearance">
      <input type="checkbox" checked={appearance} disabled={reading} onChange={e => setAppearance(e.target.checked)}/>
      {t("Görünüm ayarlarımı da geri yükle")}
    </label>
    <button type="button" disabled={reading} onClick={() => input.current?.click()}>
      <Upload size={15}/> {t("Yedek dosyasını içe aktar")}
    </button>
    <input hidden ref={input} type="file" accept="application/json,.json" onChange={e => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (file) void readFile(file);
    }}/>
  </>;
}
