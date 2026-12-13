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
