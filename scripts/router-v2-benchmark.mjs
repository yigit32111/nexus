// Synthetic inputs only. No provider, session, pricing, database or network access.
import assert from "node:assert/strict";
import { cases } from "./rc3-quality-cases.mjs";
import { selectRoute } from "../lib/core/auto-selection.ts";
import { RoutingWindow } from "../lib/core/routing-window.ts";
import { compactHistory } from "../lib/core/smart-context.ts";
import { isFreeModel, modelOutputLimit } from "../lib/core/model-policy.ts";
const health = new RoutingWindow();
const catalog = Array.from({ length: 60 }, (_, i) => ({
  id: "fixture/" + ["fast", "code", "reason", "generic"][i % 4] + i,
  context: 32000,
  vision: i % 4 === 3,
  maxCompletionTokens: i % 3 === 0 ? 256 : 8192,
  prompt: i % 11 === 0 ? 0.001 : 0,
  completion: 0,
  request: 0,
  image: 0,
  supported: [],
}));
for (const [i, m] of catalog.entries()) {
  for (let n = 0; n < 10; n++)
    health.observe(m.id, {
      kind: "first",
      latency: i % 5 === 0 ? 10500 : 550,
      at: n,
      ok: true,
      cost: 0,
      bytes: 0,
      fallback: false,
    });
}
const result = {};
for (const mode of ["disabled", "shadow", "active"]) {
  let changes = 0,
    limited = 0;
  const timings = [];
  for (let i = 0; i < 10; i++)
    for (const item of cases) {
      const args = {
        query: item.prompt,
        stream: true,
        images: 0,
        inputTokens: 1024,
        requested: "auto",
        defaultId: "",
        maxCompletionTokens: 4096,
      };
      const start = performance.now();
      const r = selectRoute(catalog, args, () => 0, health, mode, 100);
      timings.push(performance.now() - start);
      assert.ok(r.model && isFreeModel(r.model));
      changes += Number(!!r.decision?.changed);
      limited += Number(modelOutputLimit(r.model, 1024, 4096) < 4096);
    }
  timings.sort((a, b) => a - b);
  result[mode] = {
    samples: timings.length,
    changes,
    limited,
    p50: timings[Math.floor(timings.length * 0.5)],
    p95: timings[Math.floor(timings.length * 0.95)],
  };
}
const query = "Veritabanı performansını etkileyen faktörler nelerdir?";
const history = Array.from({ length: 31 }, (_, i) => ({
  role: i % 2 ? "assistant" : "user",
  content:
    i === 30
      ? query
      : "Veritabanı performansını indeksler etkiler. " +
        "Verileri düzenli denetle. ".repeat(110),
}));
const size = (v2) =>
  Buffer.byteLength(
    JSON.stringify(
      compactHistory(history, {
        enabled: true,
        hasAttachments: false,
        query,
        v2,
      }).messages,
    ),
  );
console.log({
  cases: cases.length,
  models: catalog.length,
  ...result,
  bytes: {
    original: Buffer.byteLength(JSON.stringify(history)),
    legacy: size(false),
    v2: size(true),
  },
});
