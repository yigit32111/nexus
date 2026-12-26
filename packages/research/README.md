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

## Local build additions

Run `npm run test:sdk` at the repository root. The following exports are verified against the local tarball. The published preview may have a different API.

~~~js
import { evidenceManifest, verifyClaims } from "@nexus-ai1/research";
const sources = [{ title: "Plan", url: "https://example.org/plan", excerpt: "Plan costs 15 USD." }];
const claims = verifyClaims("Plan costs 15 USD [web 1]", sources);
const evidence = await evidenceManifest(sources, "Plan price");
console.log(claims[0].status, evidence[0].sourceId);
~~~

Use the final ordered list of at most six distinct valid sources. The manifest rejects inputs that would require renumbering. Web Crypto in Node 22 or a secure browser context computes the source ID from the canonical URL and the content hash from the trimmed NFC excerpt. Pass a known ISO UTC acquisition time as the optional third argument. Missing times stay null. The hash identifies the supplied excerpt only.

`verifyClaims` uses bounded lexical comparisons of numbered statements, including possible numeric or polarity conflicts. Review the original documents before relying on the result. `rankEvidence` takes a list, query, and RRF bonus map and returns a newly ordered list. Rank before assigning citation numbers.
