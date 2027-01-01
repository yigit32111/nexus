// Owner-authored answers are exact phrases. They do not participate in vector
// searches and never borrow the source or verification badge of a catalog fact.
export const manualModel = "manual-1";
export const yearToken = "{{yıl}}";
export const yearExample = {
  question: "Şu an hangi yıldayız?",
  aliases: ["Şuan hangi yıldayız?", "Hangi yıldayız?", "Bu yıl hangi yıl?"],
  answer: "Şu an {{yıl}} yılındayız.",
};
export function renderAnswer(template: string, now = new Date()) {
  if (!template.includes(yearToken)) return template;
  const year = new Intl.DateTimeFormat("tr-TR", {
    year: "numeric",
    timeZone: "Europe/Istanbul",
  }).format(now);
  return template.replaceAll(yearToken, year);
}

export function manualKey(value: string) {
  if (typeof value !== "string" || value.length > 180 || /[\p{Cc}\p{Cf}]/u.test(value)) return "";
  const key = value
    .normalize("NFC")
    .trim()
    .replace(/\s+/gu, " ")
    .replaceAll("’", "'")
    .replace(/\s*\?$/u, "");
  // Keep case significant for code, formulas, units and identifiers.
  return /^[\p{L} ']+$/u.test(key) ? key.toLocaleLowerCase("tr-TR") : key;
}

type Input = { question?: unknown; answer?: unknown; aliases?: unknown };
export function manualDraft({ question, answer, aliases }: Input) {
  if (typeof question !== "string" || !manualKey(question))
    return { error: "Tek satırda en fazla 180 karakterlik bir soru yaz." } as const;
  if (
    typeof answer !== "string" ||
    !answer.trim() ||
    answer.length > 1500 ||
    /[\p{Cc}]/u.test(answer.replace(/[\r\n\t]/g, "")) ||
    /\{\{|\}\}/.test(answer.replaceAll(yearToken, ""))
  )
    return {
      error: "1–1.500 karakterlik bir cevap yaz. Otomatik alan olarak yalnızca {{yıl}} kullanılabilir.",
    } as const;
  if (
    !Array.isArray(aliases) ||
    aliases.length > 10 ||
    !aliases.every((a) => typeof a === "string" && manualKey(a))
  )
    return { error: "En fazla 10 farklı soru yazımı ekle. Her biri 180 karakteri geçmemeli." } as const;
  const keys = [question, ...aliases].map(manualKey);
  if (new Set(keys).size !== keys.length)
    return { error: "Aynı soru birden fazla kez yazılmış. Tekrarlanan satırı kaldır." } as const;
  return {
    value: {
      question: question.trim(),
      answer: answer.trim(),
      aliases: aliases.map((a: string) => a.trim()),
      manual_keys: keys,
    },
  } as const;
}
