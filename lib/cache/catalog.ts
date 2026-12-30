// Only independently curated intent families enter the public namespace.
// No captured text or arbitrary provider output becomes a candidate.
export type Language = "tr" | "en";
export const ttl = {
  math: 365,
  language: 180,
  vocabulary: 180,
  science: 180,
  history: 90,
  geography: 90,
  culture: 30,
  programming: 30,
  greeting: 7,
};
export type Category = keyof typeof ttl;
export type Fact = {
  intent: string;
  lang: Language;
  category: Category;
  question: string;
  answer: string;
  source: string;
  variants: string[];
};
function fact(
  intent: string,
  lang: Language,
  category: Category,
  answer: string,
  source: string,
  ...variants: string[]
): Fact {
  return {
    intent,
    lang,
    category,
    answer,
    source,
    question: variants[0],
    variants,
  };
}
const turkey = "https://www.britannica.com/place/Ankara",
  germany = "https://www.britannica.com/place/Berlin",
  photo = "https://www.britannica.com/science/photosynthesis",
  apple = "https://dictionary.cambridge.org/dictionary/english-german/apple";
export const library = [
  fact(
    "capital-tr",
    "tr",
    "geography",
    "Türkiye’nin başkenti Ankara’dır.",
    turkey,
    "Türkiye'nin başkenti neresidir?",
    "Türkiye'nin başkenti hangi şehir?",
    "Türkiye'nin başkentini söyle.",
    "Türkiye'nin başkenti neresi?",
    "Türkiye'nin başkenti hangi şehirdir?",
  ),
  fact(
    "capital-de",
    "tr",
    "geography",
    "Almanya’nın başkenti Berlin’dir.",
    germany,
    "Almanya'nın başkenti neresidir?",
    "Almanya'nın başkenti hangi şehir?",
    "Almanya'nın başkenti neresi?",
  ),
  fact(
    "capital-tr",
    "en",
    "geography",
    "The capital of Türkiye is Ankara.",
    turkey,
    "What is the capital of Turkey?",
    "Which city is the capital of Turkey?",
    "What is Türkiye's capital?",
  ),
  fact(
    "capital-de",
    "en",
    "geography",
    "The capital of Germany is Berlin.",
    germany,
    "What is the capital of Germany?",
    "Which city is the capital of Germany?",
    "What is Germany's capital?",
  ),
  fact(
    "photosynthesis",
    "tr",
    "science",
    "Fotosentez, ışık enerjisinin kimyasal enerjiye dönüştürüldüğü süreçtir.",
    photo,
    "Fotosentez nedir?",
    "Fotosentezin tanımı nedir?",
    "Fotosentezi tanımla.",
  ),
  fact(
    "photosynthesis",
    "en",
    "science",
    "Photosynthesis is the process of converting light energy into chemical energy.",
    photo,
    "What is photosynthesis?",
    "Define photosynthesis.",
    "What is the definition of photosynthesis?",
  ),
  fact(
    "apple-de",
    "tr",
    "vocabulary",
    "Elma kelimesinin Almancası “der Apfel”dir.",
    apple,
    "Almancada elma ne demek?",
    "Elma kelimesinin Almancası nedir?",
  ),
  fact(
    "apple-de",
    "en",
    "vocabulary",
    "The German word for apple is “der Apfel”.",
    apple,
    "What is apple in German?",
    "How do you say apple in German?",
  ),
];
export function normalizeQuestion(text: string, lang: Language) {
  // Case-fold only inside the closed natural language grammar.
  const n = text
    .normalize("NFC")
    .trim()
    .replace(/\s+/gu, " ")
    .replaceAll("’", "'")
    .replace(/\s*\?$/u, "");
  return /^[\p{L} ']+\.?$/u.test(n) && !/[A-Z]{2,}.*[a-z]/.test(n)
    ? n.toLocaleLowerCase(lang).replace(/\.$/u, "")
    : n;
}
// Precompute only curated phrases. Never retain lookup text.
const phrases = new Map<string, Fact>();
// Expand only complete questions from a finite grammar. Unknown countries,
// extra clauses, dates, personal context and negation never match a prefix.
function capitalQuestions(f: Fact): string[] {
  if (f.intent !== "capital-tr" && f.intent !== "capital-de") return [];
  const tr = f.intent === "capital-tr";
  if (f.lang === "tr") {
    const countries = tr ? ["Türkiye'nin", "Türkiye Cumhuriyeti'nin"] : ["Almanya'nın"];
    return countries.flatMap(country =>
      ["neresi", "neresidir", "nedir", "hangi şehir", "hangi şehirdir", "hangi kenttir"]
        .map(end => country + " başkenti " + end + "?"),
    );
  }
  return (tr ? ["Türkiye", "Turkey"] : ["Germany"]).flatMap(country => [
    "What is the capital of " + country + "?",
    "Name the capital of " + country + ".",
    "Which city is the capital of " + country + "?",
    "What is " + country + "'s capital?",
    "Which city serves as " + country + "'s capital?",
  ]);
}
for (const f of library) {
  for (const phrase of [...f.variants, ...capitalQuestions(f)]) {
    const key = f.lang + ":" + normalizeQuestion(phrase, f.lang);
    if (phrases.has(key) && phrases.get(key) !== f) throw new Error("Conflicting cache phrase");
    phrases.set(key, f);
  }
}
export function resolveFact(raw: string): Fact | undefined {
  if (typeof raw !== "string" || !raw || raw.length > 150) return;
  for (const lang of ["tr","en"] as const) {
    const match = phrases.get(lang + ":" + normalizeQuestion(raw, lang));
    if (match) return match;
  }
  const n = raw
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\s*\?$/, "");
  const en = /^what is /i.test(n);
  const m = (
    en
      ? /^what is (0|[1-9]\d?) ?([+-]) ?(0|[1-9]\d?)$/i
      : /^(0|[1-9]\d?) ?([+-]) ?(0|[1-9]\d?) (kaçtır|eder)$/iu
  ).exec(n);
  if (!m) return;
  const [, a, op, b] = m,
    expr = a + " " + op + " " + b;
  const answer = op === "+" ? Number(a) + Number(b) : Number(a) - Number(b);
  return fact(
    "math-" + a + (op === "+" ? "plus" : "minus") + b,
    en ? "en" : "tr",
    "math",
    expr + " = " + answer,
    "https://www.britannica.com/science/arithmetic",
    en ? "What is " + expr + "?" : expr + " kaçtır?",
    en ? "What is " + a + op + b + "?" : expr + " eder?",
  );
}
export function identity(f: Fact) {
  return f.lang + ":" + f.intent;
}
export const vectorVersion = "concept-1";
export function embedding(f: Fact) {
  // Explicit concept features shared between languages. Language is filtered separately.
  const v = Array<number>(32).fill(0);
  v[Object.keys(ttl).indexOf(f.category)] = 1;
  const math = /^math-(\d+)(plus|minus)(\d+)$/.exec(f.intent);
  if (math) {
    v[math[2] === "plus" ? 10 : 11] = 1;
    for (let i = 0; i < 7; i++) {
      v[12 + i] = (+math[1] >> i) & 1;
      v[19 + i] = (+math[3] >> i) & 1;
    }
  } else
    v[
      26 +
        ["capital-tr", "capital-de", "photosynthesis", "apple-de"].indexOf(
          f.intent,
        )
    ] = 1;
  return v;
}
export type Entry = {
  model: string;
  id: string;
  version: number;
  status: string;
  verified_at: string;
  expires_at: string;
  quality: number;
  aliases: string[];
  pinned: boolean;
} & Fact;
export function validateCandidate(f: Fact, row: Entry, now = Date.now()) {
  return (
    !!row &&
    row.status === "VERIFIED" &&
    row.model === vectorVersion &&
    typeof row.verified_at === "string" &&
    typeof row.expires_at === "string" &&
    Date.parse(row.verified_at) <= now &&
    Date.parse(row.expires_at) > now &&
    Number.isInteger(row.quality) && row.quality >= 95 && row.quality <= 100 &&
    row.intent === f.intent &&
    row.lang === f.lang &&
    row.category === f.category &&
    row.source === f.source &&
    row.answer === f.answer &&
    row.question === f.question &&
    Array.isArray(row.aliases) &&
    row.aliases.every(
      (a) => identity(resolveFact(a) ?? { ...f, intent: "" }) === identity(f),
    )
  );
}
