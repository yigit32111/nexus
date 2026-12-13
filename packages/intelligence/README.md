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
