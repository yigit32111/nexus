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

Build and install from the [SDK guide](../../packages/README.md). Package names target the nexus-ai1 organization; no npm registry publication is claimed.
