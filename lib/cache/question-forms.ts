import type { Fact } from "./catalog.ts";

// Closed grammar. Expand only editorial constants, never user-provided slots.
// Qualifiers (years, extra subjects, requested depth, etc.) cannot be stripped.
function capitalForms(country: "tr" | "de", lang: Fact["lang"]) {
  const turkey = country === "tr";
  if (lang === "tr") {
    const names = turkey
      ? [["Türkiye'nin", "Türkiye'ye"], ["Türkiye Cumhuriyeti'nin", "Türkiye Cumhuriyeti'ne"]]
      : [["Almanya'nın", "Almanya'ya"]];
    const questions = ["neresi", "neresidir", "nedir", "hangi şehir", "hangi şehirdir", "hangi kent", "hangi kenttir"];
    const requests = ["söyle", "söyler misin", "yaz", "yazar mısın", "belirt"];
    return names.flatMap(([of, to]) => [
      ...questions.map(end => of + " başkenti " + end),
      ...["başkentini", "başkentinin adını"].flatMap(noun =>
        requests.map(verb => [of, noun, verb].join(" "))),
      ...["Hangi şehir", "Hangi kent"].map(start => start + " " + to + " başkentlik yapıyor"),
    ]);
  }
  return (turkey ? ["Türkiye", "Turkey"] : ["Germany"]).flatMap(name =>
    ["capital", "capital city"].flatMap(noun => [
      ...["the " + noun + " of " + name, name + "'s " + noun].flatMap(subject => [
        "What is " + subject,
        "Which city is " + subject,
        "Name " + subject,
        "What is " + subject + " called",
        subject + " is called what",
      ]),
      "Which city serves as " + name + "'s " + noun,
    ]),
  );
}

export function questionForms(f: Fact): string[] {
  switch (f.intent) {
    case "capital-tr":
      return capitalForms("tr", f.lang);
    case "capital-de":
      return capitalForms("de", f.lang);
    case "photosynthesis":
      return f.lang === "tr"
        ? [
            ...["anlamı", "tanımı"].flatMap(noun =>
              ["ne", "nedir"].map(end => "Fotosentezin " + noun + " " + end)),
            "Fotosentez ne demek", "Fotosentez ne demektir", "Fotosentez nasıl tanımlanır",
            "Fotosentezi tanımlar mısın",
          ]
        : ["What does photosynthesis mean", "What is the meaning of photosynthesis",
            "How is photosynthesis defined", "Can you define photosynthesis"];
    case "apple-de":
      return f.lang === "tr"
        ? [
            ...["Elmanın", "Elma kelimesinin", "Elma sözcüğünün"].flatMap(subject =>
              ["ne", "nedir"].map(end => subject + " Almancası " + end)),
            ...["nasıl söylenir", "nasıl denir", "ne demek"].flatMap(end =>
              ["Almancada elma " + end, "Elma Almancada " + end, "Elma Almanca " + end]),
          ]
        : ["apple", "an apple"].flatMap(word => [
            "Translate " + word + " into German", "Translate " + word + " to German",
            "What is the German for " + word, "What is the German word for " + word,
            "How do you say " + word + " in German", "What is " + word + " in German",
          ]);
    default:
      return [];
  }
}
