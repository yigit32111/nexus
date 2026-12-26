# @nexus-ai1/router

Local free-model selection extracted from NEXUS. Supply a trusted, current catalog; this package performs no inference or network calls.

```js
import { chooseFreeModel } from "@nexus-ai1/router";
const model = chooseFreeModel([
  {id:"example/free",context:32000,vision:false,prompt:0,completion:0,request:0,image:0,supported:[]}
], "Explain TypeScript", {inputTokens:100});
console.log(model?.id);
```

Catalog pricing is not a guarantee of actual provider cost. The caller must validate current pricing, provider responses, quotas, authorization and budget. No paid fallback or account-level enforcement is included.

Install the published preview with `npm install @nexus-ai1/router@0.1.0`. See the [SDK guide](https://github.com/yigit32111/nexus/tree/main/packages) and [combined quickstart](https://github.com/yigit32111/nexus/tree/main/packages/examples) for source builds, examples and publication verification status.

## New in source version 0.2.0

`planFreeRoute(catalog, query, options)` returns a primary candidate, ordered fallback IDs, predicted output limits, eligible count, and rejection counts. Duplicate catalog IDs are all rejected rather than trusting the first conflicting record. Invalid pricing, paid entries, blocked IDs, insufficient capacity/capabilities, and missing required parameters cannot become fallbacks.

```js
import { planFreeRoute } from "@nexus-ai1/router";
const free = { id: "example/fast", context: 32000, vision: false,
  prompt: 0, completion: 0, request: 0, image: 0, supported: ["response_format"] };
const route = planFreeRoute([free, { ...free, id: "example/backup" }], "Explain TypeScript", {
  inputTokens: 100,
  minOutputTokens: 512,
  desiredOutputTokens: 1024,
  maxCandidates: 2,
  blockedIds: [],
  requiredParameters: ["response_format"]
});
console.log(route.selected, route.fallbacks, route.rejected);
```

The plan accepts at most 10,000 catalog entries and at most 10 candidates. It observes an optional synchronous `healthScore(id)` callback once per eligible ID, and supports input images, native video, and planner purpose. No eligible model yields `selected: null`, not a paid fallback. The application is still responsible for refreshing provider metadata, confirming prices, permissions, quotas and budget before each attempt; a zero catalog price is not a billing guarantee.
