import assert from "node:assert/strict";
import { automaticIntelligence } from "@nexus-ai1/intelligence";
import { fuseResearchRanks, researchUrlKey } from "@nexus-ai1/research";
import { chooseFreeModel } from "@nexus-ai1/router";

// An offline example: no API key, provider calls, or account data.
const question = "Compare TypeScript documentation";
const plan = automaticIntelligence(question, { webAccess: false }, {
  attachments: false, comparison: false, live: false
});
const { rows } = fuseResearchRanks([
  [{ title: "TypeScript Handbook", url: "https://www.typescriptlang.org/docs/handbook/intro.html?utm_source=example" }],
  [{ title: "TypeScript Handbook", url: "https://www.typescriptlang.org/docs/handbook/intro.html" }]
]);
const free = { id: "example/free", context: 32000, vision: false,
  prompt: 0, completion: 0, request: 0, image: 0, supported: [] };
const paid = { ...free, id: "example/paid", prompt: 0.001 };
const selected = chooseFreeModel([paid, free], question, { inputTokens: 100 });
assert.equal(plan.webAllowed, false);
assert.equal(rows.length, 1);
assert.equal(selected?.id, "example/free");
console.log(JSON.stringify({
  webAllowed: plan.webAllowed,
  evidence: rows.map(row => ({ title: row.title, url: researchUrlKey(row.url) })),
  selectedModel: selected?.id
}, null, 2));
