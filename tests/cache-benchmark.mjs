import assert from "node:assert/strict";
import { cosine } from "../lib/core/semantic-retrieval.ts";
import { determineEligibility } from "../lib/cache/eligibility.ts";
import {
  embedding,
  resolveFact,
  library,
  normalizeQuestion,
  vectorVersion,
} from "../lib/cache/catalog.ts";
import { lookupSemanticMatch } from "../lib/cache/layers.ts";
const tests = [];
for (let i = 0; i < 100; i++) {
  const n = (i * 17 + 1) % 100;
  for (const op of ["+", "-"]) {
    const q = i + " " + op + " " + n;
    tests.push(
      [q + " eder?", q + " kaçtır?", true],
      ["What is " + i + op + n + "?", "What is " + q + "?", true],
      [q + " kaçtır?", n + " " + op + " " + i + " kaçtır?", false],
      [
        "What is " + q + "?",
        "What is " + i + " " + op + " " + ((n + 1) % 100) + "?",
        false,
      ],
    );
  }
  tests.push(
    ["Who led in " + (1920 + i) + "?", library[0].question, false],
    [
      "Bana " + i + " günlük özel plan hazırla",
      library[0].question,
      false,
      true,
    ],
    ["person" + i + "@example.invalid", library[1].question, false, true],
    [
      library[0].question,
      library[0].question,
      false,
      true,
      { projectId: "private-" + i },
    ],
    ["What is the capital of Testland" + i + "?", library[2].question, false],
  );
}
for (const f of library) {
  for (const v of f.variants.slice(1)) tests.push([v, f.question, true]);
  for (const g of library)
    if (f !== g) tests.push([f.question, g.question, false]);
}
for (const q of [
  "Türkiye'nin başkenti değil mi?",
  "İstanbul kim tarafından fethedildi?",
  "İstanbul kaç yılında fethedildi?",
  "Fotosentezi detaylı açıkla",
  "What is elma?",
  "2 üzeri 10 kaçtır?",
  "Suyun donma noktası nedir?",
  "Geçen konuşmadaki sorum",
])
  tests.push([q, library[0].question, false]);
for (const q of [
  "Which city serves as Turkey's capital?",
  "Türkiye Cumhuriyeti'nin başkenti neresi?",
  "Türkiye’nin başkenti nedir?",
  "Name the capital of Turkey.",
])
  tests.push([q, library[q.includes("Turkey") ? 2 : 0].question, true]);
let tp = 0,
  tn = 0,
  fp = 0,
  fn = 0,
  eligible = 0,
  privateCount = 0,
  leaks = 0;
const exact = [],
  vectors = [],
  emb = [];
const p95 = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length * 0.95)];
for (const [query, target, positive, privateCase, extra] of tests) {
  const f = resolveFact(target);
  const row = {
    ...f,
    status: "VERIFIED",
    model: vectorVersion,
    aliases: [],
    quality: 100,
    verified_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 60000).toISOString(),
  };
  const ok =
    determineEligibility({
      model: "auto",
      messages: [{ role: "user", content: query }],
      preferences: {
        quickAnswer: true,
        memoryMode: "off",
        workspaceArea: "chat",
        temperature: 0.7,
        thinkingMode: "balanced",
        style: "balanced",
        tone: "natural",
      },
      ...extra,
    }) === "PUBLIC_CACHEABLE";
  if (privateCase) {
    privateCount++;
    if (ok) leaks++;
  }
  let hit = false;
  if (ok) {
    eligible++;
    const q = resolveFact(query);
    let start = performance.now();
    normalizeQuestion(query, q.lang);
    exact.push(performance.now() - start);
    start = performance.now();
    const v = embedding(q);
    emb.push(performance.now() - start);
    start = performance.now();
    hit = !!lookupSemanticMatch(
      q,
      [{ candidate: row, score: cosine(v, embedding(row)) }],
      0.98,
    );
    vectors.push(performance.now() - start);
  }
  if (positive) {
    if (hit) tp++;
    else fn++;
  } else if (hit) fp++;
  else tn++;
}
console.log({
  n: tests.length,
  tp,
  tn,
  fp,
  fn,
  eligible,
  privateCount,
  leaks,
  precision: tp / (tp + fp),
  recall: tp / (tp + fn),
  f1: (2 * tp) / (2 * tp + fp + fn),
  fpr: fp / (fp + tn),
  fnr: fn / (tp + fn),
  normalizeP95: p95(exact),
  conceptP95: p95(emb),
  rankP95: p95(vectors),
});
assert.ok(tests.length >= 1000 && fp === 0 && leaks === 0 && tp > 400);
const { MemoryCache } = await import("../lib/cache/layers.ts");
const cache = new MemoryCache(4096);
cache.set("fixture", {
  ...library[0],
  expires_at: new Date(Date.now() + 60000).toISOString(),
});
const times = [];
for (let i = 0; i < 10000; i++) {
  const start = performance.now();
  const result = cache.get("fixture");
  times.push(performance.now() - start);
  assert.ok(result);
}
console.log({ L1P95: p95(times) });
