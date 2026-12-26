import assert from "node:assert/strict";
import { planRequest } from "@nexus-ai1/intelligence";
import { prepareEvidence, reviewEvidenceAnswer } from "@nexus-ai1/research";
import { planFreeRoute } from "@nexus-ai1/router";

const query = "Search the web for API pricing";
const plan = planRequest(query, { dataClassification: "public" });
assert.equal(plan.recommendWeb, false); // no consent: never recommend external lookup

const bundle = await prepareEvidence([
  [{ title: "API prices", url: "https://docs.example.org/price?utm_source=demo", excerpt: "Price is 4 USD." }],
  [{ title: "API prices", url: "https://docs.example.org/price", excerpt: "Price is 4 USD." }],
], "API price");
const review = reviewEvidenceAnswer("Price is 4 USD [web 1]", bundle);
assert.equal(bundle.sources.length, 1);
assert.equal(review.counts.SUPPORTED, 1);

const free = { id: "example/fast", context: 32000, vision: false,
  prompt: 0, completion: 0, request: 0, image: 0, supported: [] };
const route = planFreeRoute([
  free, { ...free, id: "example/backup" }, { ...free, id: "example/paid", completion: 0.01 },
], query, { inputTokens: 100, maxCandidates: 2, desiredOutputTokens: 1024 });
assert.equal(route.selected?.id, free.id);
assert.equal(route.fallbacks.length, 1);
assert.equal(route.rejected.paid, 1);
console.log(JSON.stringify({ plan, evidence: bundle.stats, review: review.counts, route }, null, 2));
