# @nexus-ai1/intelligence

Local request planning and intent classification extracted from NEXUS. No network calls, model inference, credentials, or runtime dependencies.

```js
import { automaticIntelligence } from "@nexus-ai1/intelligence";
const plan = automaticIntelligence("Search the web for React release notes", {}, {
  attachments: false, comparison: false, live: false
});
console.log(plan.webAllowed, plan.expandResearch, plan.thinking);
```

The classifier is heuristic and primarily tuned for Turkish and English. It does not execute requests or provide authorization. Your application must enforce user consent and privacy independently.

Install the published preview with `npm install @nexus-ai1/intelligence@0.1.0`. See the [SDK guide](https://github.com/yigit32111/nexus/tree/main/packages) and [combined quickstart](https://github.com/yigit32111/nexus/tree/main/packages/examples) for source builds, examples and publication verification status.

## New in source version 0.2.0

`planRequest(query, options)` builds a structured, conservative recommendation without echoing the question. External lookup is ineligible by default; both explicit public data classification and task-specific external lookup consent are required.

```js
import { planRequest } from "@nexus-ai1/intelligence";
const plan = planRequest("Search the web for React release notes", {
  dataClassification: "public",
  externalLookupConsent: true,
  prefs: { webAccess: true, responseCache: false },
});
console.log(plan.route, plan.recommendWeb, plan.reasons);
```

Scope flags (`attachments`, `contextual`, `comparison`, `live`, `specialContext`), no-web preferences, or the core private/long-input heuristic can suppress external lookup. Cache eligibility requires an explicitly public, stable request and explicit cache opt-in. These are advisory signals—not DLP, authorization, permission enforcement, or a guarantee that a query is public. The application must perform its own privacy, consent, quota and dispatch checks. No external request is made by the SDK.
