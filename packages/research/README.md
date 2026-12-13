# @nexus-ai1/research

Local evidence processing extracted from NEXUS. Pass source lists from your own search providers; this package does not crawl the web or validate claims.

```js
import { fuseResearchRanks, researchUrlKey } from "@nexus-ai1/research";
const result = fuseResearchRanks([
  [{ title: "Example", url: "https://example.com/docs?utm_source=test" }],
  [{ title: "Example", url: "https://example.com/docs" }]
]);
console.log(result.rows, researchUrlKey(result.rows[0].url));
```

Rank fusion is a ranking signal, not corroboration. URL syntax checks are not SSRF protection or authorization to fetch a URL. Source text is untrusted.

Install the published preview with `npm install @nexus-ai1/research@0.1.0`. See the [SDK guide](https://github.com/yigit32111/nexus/tree/main/packages) and [combined quickstart](https://github.com/yigit32111/nexus/tree/main/packages/examples) for source builds, examples and publication verification status.
