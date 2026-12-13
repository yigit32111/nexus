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

Build and install from the [SDK guide](../../packages/README.md). Package names target the nexus-ai1 organization; no npm registry publication is claimed.
