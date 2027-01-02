import { resolveFact } from "./catalog.ts";
import { ownerQuestion } from "./eligibility.ts";

// Only a closed grammar may leave a conversation. A personal question that
// merely contains one of these words must never enter the review queue.
const topics = {
  science:
    "atom|molekül|yer çekimi|yerçekimi|ışık yılı|fotosentez|enerji|elektrik|hücre|karadelik|kara delik|güneş sistemi|evren|kuvvet|sürtünme kuvveti|iklim|dna|rna|mitoz|mayoz|osmosis|photosynthesis|gravity|a black hole|an atom",
  programming:
    "python|javascript|typescript|css|html|sql|http|https|api|bir api|json|react|node.js|git|algoritma|yapay zeka|yapay zekâ|makine öğrenmesi|programlama|veri tabanı|an api|an algorithm|machine learning|artificial intelligence",
  math: "pi sayısı|asal sayı|asal sayılar|bir asal sayı|kesir|türev|integral|logaritma|denklem|karekök|pisagor teoremi|a prime number|a derivative|pi",
  vocabulary:
    "empati|metafor|özgürlük|demokrasi|adalet|felsefe|dil bilgisi|sıfat|fiil|isim|zamir|sustainability|hello|apple|book|water|empathy|democracy",
  history:
    "rönesans|reform|sanayi devrimi|kurtuluş savaşı|tanzimat fermanı|the renaissance|the industrial revolution",
};
const terms = Object.entries(topics).map(([category, terms]) => ({
  category,
  terms: new Set(terms.split("|")),
}));
const dates = new Set([
  "istanbul ne zaman fethedildi",
  "cumhuriyet ne zaman ilan edildi",
  "türkiye cumhuriyeti ne zaman kuruldu",
  "ankara ne zaman başkent oldu",
  "when was the republic of turkey founded",
]);

export function publicQuestion(value: unknown) {
  if (typeof value !== "string" || value.length > 150 || /[\p{Cc}\p{Cf}]/u.test(value)) return;
  const question = value.normalize("NFC").trim().replace(/ +/g, " ");
  const normalized = question.replace(/ *\?$/, "").replaceAll("’", "'");
  const tr = normalized.toLocaleLowerCase("tr");
  const en = normalized.toLowerCase();
  const calc =
    /^(what is )?(0|[1-9]\d{0,4}) *([+*/×x÷^−-]) *(0|[1-9]\d{0,4})( kaçtır| kaç| eder| kaç eder| =)?$/.exec(
      en,
    );
  if (calc) {
    const [, prefix, a, sign, b, suffix] = calc;
    if (prefix && suffix) return;
    const op = sign.replace(/[×x]/, "*").replace("÷", "/").replace("−", "-");
    const x = Number(a),
      y = Number(b);
    if ((op === "/" && !y) || (op === "^" && (y > 8 || (!x && !y)))) return;
    const expected =
      op === "+" ? x + y : op === "-" ? x - y : op === "*" ? x * y : op === "/" ? x / y : x ** y;
    if (!Number.isSafeInteger(expected)) return;
    return { question, category: "math", key: (prefix ?? "") + a + op + b + (suffix ?? ""), expected };
  }
  const topic =
    /^(.+) (?:nedir|ne demek|ne anlama gelir|nasıl çalışır)$/.exec(tr)?.[1] ??
    /^(?:what is|define) (.+)$/.exec(en)?.[1];
  const category =
    resolveFact(question)?.category ??
    (dates.has(tr) ? "history" : terms.find((t) => topic && t.terms.has(topic))?.category);
  if (!category) return;
  return { question, category, key: tr, expected: undefined };
}

export function screenTurn(body: Record<string, unknown>) {
  const candidate = publicQuestion(ownerQuestion(body));
  if (!candidate) return;
  const p = body.preferences as Record<string, unknown>;
  const standalone =
    Array.isArray(body.messages) &&
    body.messages.length === 1 &&
    !body.memory &&
    !p.cloudMemory &&
    !p.openaiMemory &&
    !p.historyRecall &&
    !p.semanticEmbeddings &&
    (!p.style || p.style === "balanced") &&
    (!p.tone || p.tone === "natural");
  return { ...candidate, standalone };
}

export function publicAnswer(value: unknown): value is string {
  return (
    typeof value === "string" &&
    !!value.trim() &&
    value.length <= 1500 &&
    !/[\p{Cf}\p{Cc}]/u.test(value.replace(/[\n\r\t]/g, "")) &&
    !/[@<>]|\]\s*\(|https?:|www\.|(?:\d[ ().+-]?){10}|[\w-]{32,}|(?:api[ _-]?key|password|şifre|parola|token|secret|iban|bearer|telefon|e-posta|adresim|sk-|gizli anahtar)/iu.test(
      value,
    )
  );
}

// For arithmetic accept only an unambiguous result or the same equation.
// Reviewers can simplify a verbose or incorrect model answer before approval.
export function publishable(q: NonNullable<ReturnType<typeof publicQuestion>>, answer: unknown) {
  if (!publicAnswer(answer)) return false;
  if (q.expected === undefined) return true;
  const text = answer
    .replace(/[*]{2}/g, "")
    .trim()
    .replace(/[.!]$/, "")
    .replaceAll("−", "-");
  if (text === String(q.expected)) return true;
  const parts = text.split("=");
  if (parts.length !== 2 || parts[1].trim() !== String(q.expected)) return false;
  const expression = publicQuestion(parts[0]);
  return (
    expression?.expected === q.expected && expression.key === q.key.replace(/^what is /, "").split(" ")[0]
  );
}
